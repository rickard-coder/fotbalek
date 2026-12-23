import { and, eq, isNull, not, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { isWon } from "../domain/game-rules"
import type { Actor } from "../history/record-change"
import { STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { checkLiveStatus } from "./check-live-status"
import { finishWonMatch } from "./finish-won-match"
import { isWonSql } from "./is-won-sql"
import { getLiveMatch } from "./list-live-matches"
import {
	checkSeen,
	isSeenSql,
	type SeenScore,
	seenScoreInput,
} from "./seen-score"

export const scoreGoalInput = z.object({ side: z.enum(["blue", "orange"]) })
export const seenGoalInput = scoreGoalInput.extend({ seen: seenScoreInput })

export type ScoreGoalInput = z.infer<typeof scoreGoalInput>
type RefuseGoalParams = { db: Db; actor: Actor; id: string; seen: SeenScore }
type ScoreGoalParams = z.infer<typeof seenGoalInput> & {
	db: Db
	actor: Actor
	id: string
}
type ShiftScoreParams = { side: ScoreGoalInput["side"]; by: 1 | -1 }

export const shiftScore = ({ side, by }: ShiftScoreParams) =>
	side === "blue"
		? { scoreBlue: sql`${match.scoreBlue} + ${by}` }
		: { scoreOrange: sql`${match.scoreOrange} + ${by}` }

const refuseGoal = async ({ db, actor, id, seen }: RefuseGoalParams) => {
	const row = checkLiveStatus({
		row: await finishWonMatch({ db, actor, id }),
		allowed: ["live"],
	})
	checkSeen({ row, seen })
	throw new Refusal(409, STALE_VERSION)
}

export const scoreGoal = async (params: ScoreGoalParams) => {
	const { db, actor, id, side, seen } = params
	const now = Date.now()
	const [scored] = await db
		.update(match)
		.set({
			...shiftScore({ side, by: 1 }),
			goalLog: sql`json_insert(${match.goalLog}, '$[#]', ${side})`,
			lastScoreAt: now,
			updatedAt: now,
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				eq(match.status, "live"),
				isNull(match.deletedAt),
				not(isWonSql()),
				isSeenSql(seen),
			),
		)
		.returning({ scoreBlue: match.scoreBlue, scoreOrange: match.scoreOrange })
	if (!scored) return refuseGoal({ db, actor, id, seen })
	if (isWon(scored)) await finishWonMatch({ db, actor, id })
	return getLiveMatch({ db, id, viewerId: actor.id })
}
