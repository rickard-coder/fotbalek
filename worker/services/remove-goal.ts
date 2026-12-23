import { and, eq, gt, isNull, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { getLiveRow } from "./check-live-status"
import { clampRoleSwaps } from "./clamp-role-swaps"
import { getLiveMatch } from "./list-live-matches"
import type { Acting } from "./permit"
import { type ScoreGoalInput, shiftScore } from "./score-goal"
import { checkSeen, isSeenSql, type SeenScore } from "./seen-score"

type RemoveGoalParams = ScoreGoalInput & {
	db: Db
	actor: Acting
	id: string
	seen?: SeenScore
}

export const removeGoal = async (params: RemoveGoalParams) => {
	const { db, actor, id, side, seen } = params
	const score = side === "blue" ? match.scoreBlue : match.scoreOrange
	const lastOfSide = sql`(select max(key) from json_each(${match.goalLog}) where value = ${side})`
	const shifted = shiftScore({ side, by: -1 })
	const now = Date.now()
	const [removed] = await db
		.update(match)
		.set({
			...shifted,
			goalLog: sql`json_remove(${match.goalLog}, '$[' || ${lastOfSide} || ']')`,
			roleSwaps: clampRoleSwaps({
				scoreBlue: match.scoreBlue,
				scoreOrange: match.scoreOrange,
				...shifted,
			}),
			lastScoreAt: now,
			updatedAt: now,
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				eq(match.status, "live"),
				isNull(match.deletedAt),
				gt(score, 0),
				sql`${lastOfSide} is not null`,
				isSeenSql(seen),
			),
		)
		.returning({ id: match.id })
	if (!removed) {
		const row = await getLiveRow({ db, id, allowed: ["live"] })
		checkSeen({ row, seen })
		const scored = side === "blue" ? row.scoreBlue : row.scoreOrange
		throw new Refusal(
			409,
			scored === 0 ? "This team has no goals." : STALE_VERSION,
		)
	}
	return getLiveMatch({ db, id, viewerId: actor.id })
}
