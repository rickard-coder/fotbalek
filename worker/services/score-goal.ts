import { and, eq, isNull, lt, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { GOAL } from "../domain/game-rules"
import type { Actor } from "../history/record-change"
import { STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { checkLiveStatus } from "./check-live-status"
import { finishWonMatch, hasWinner } from "./finish-won-match"
import { getLiveMatch } from "./list-live-matches"

export const scoreGoalInput = z.object({ side: z.enum(["blue", "orange"]) })

export type ScoreGoalInput = z.infer<typeof scoreGoalInput>
type ScoreGoalParams = ScoreGoalInput & { db: Db; actor: Actor; id: string }
type RefuseGoalParams = { db: Db; actor: Actor; id: string }
type ShiftScoreParams = { side: ScoreGoalInput["side"]; by: 1 | -1 }

export const shiftScore = ({ side, by }: ShiftScoreParams) =>
	side === "blue"
		? { scoreBlue: sql`${match.scoreBlue} + ${by}` }
		: { scoreOrange: sql`${match.scoreOrange} + ${by}` }

const refuseGoal = async ({ db, actor, id }: RefuseGoalParams) => {
	checkLiveStatus({
		row: await finishWonMatch({ db, actor, id }),
		allowed: ["live"],
	})
	throw new Refusal(409, STALE_VERSION)
}

export const scoreGoal = async (params: ScoreGoalParams) => {
	const { db, actor, id, side } = params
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
				lt(match.scoreBlue, GOAL),
				lt(match.scoreOrange, GOAL),
			),
		)
		.returning({ scoreBlue: match.scoreBlue, scoreOrange: match.scoreOrange })
	if (!scored) return refuseGoal({ db, actor, id })
	if (hasWinner(scored)) await finishWonMatch({ db, actor, id })
	return getLiveMatch({ db, id, viewerId: actor.id })
}
