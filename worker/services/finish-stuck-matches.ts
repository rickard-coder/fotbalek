import { and, eq, gte, inArray, isNull, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, user } from "../db/schema"
import { GOAL } from "../domain/game-rules"
import { finishWonMatch } from "./finish-won-match"

type FinishStuckMatchesParams = { db: Db; ids?: string[] }

export const finishStuckMatches = async ({
	db,
	ids,
}: FinishStuckMatchesParams) => {
	const stuck = await db
		.select({ id: match.id, actorId: user.id, actorName: user.name })
		.from(match)
		.innerJoin(user, eq(user.id, match.createdBy))
		.where(
			and(
				inArray(match.status, ["live", "paused"]),
				isNull(match.deletedAt),
				or(gte(match.scoreBlue, GOAL), gte(match.scoreOrange, GOAL)),
				ids === undefined ? undefined : inArray(match.id, ids),
			),
		)
	for (const { id, actorId, actorName } of stuck) {
		await finishWonMatch({ db, actor: { id: actorId, name: actorName }, id })
	}
	return stuck.length
}
