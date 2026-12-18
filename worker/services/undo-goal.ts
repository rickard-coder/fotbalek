import { and, eq, isNull, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { getLiveRow } from "./check-live-status"
import { clampRoleSwaps } from "./clamp-role-swaps"
import { getLiveMatch } from "./list-live-matches"
import type { Acting } from "./permit"

type UndoGoalParams = { db: Db; actor: Acting; id: string }

export const undoGoal = async ({ db, actor, id }: UndoGoalParams) => {
	const now = Date.now()
	const last = sql`json_extract(${match.goalLog}, '$[#-1]')`
	const scoreBlue = sql`${match.scoreBlue} - (${last} = 'blue')`
	const scoreOrange = sql`${match.scoreOrange} - (${last} = 'orange')`
	const [undone] = await db
		.update(match)
		.set({
			scoreBlue,
			scoreOrange,
			goalLog: sql`json_remove(${match.goalLog}, '$[#-1]')`,
			roleSwaps: clampRoleSwaps({ scoreBlue, scoreOrange }),
			lastScoreAt: now,
			updatedAt: now,
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				eq(match.status, "live"),
				isNull(match.deletedAt),
				sql`json_array_length(${match.goalLog}) > 0`,
			),
		)
		.returning({ id: match.id })
	if (!undone) {
		const row = await getLiveRow({ db, id, allowed: ["live"] })
		throw new Refusal(
			409,
			row.goalLog.length === 0 ? "Zatím nepadl žádný gól." : STALE_VERSION,
		)
	}
	return getLiveMatch({ db, id, viewerId: actor.id })
}
