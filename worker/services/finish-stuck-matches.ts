import { and, gte, inArray, isNull, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { GOAL } from "../domain/game-rules"
import { Refusal } from "../refusal"
import { finishWonMatch } from "./finish-won-match"

type FinishStuckMatchesParams = { db: Db; ids?: string[] }

const AUTOMATIC_ACTOR_NAME = "Fotbálek (automaticky)"

export const finishStuckMatches = async ({
	db,
	ids,
}: FinishStuckMatchesParams) => {
	const stuck = await db
		.select({ id: match.id, createdBy: match.createdBy })
		.from(match)
		.where(
			and(
				inArray(match.status, ["live", "paused"]),
				isNull(match.deletedAt),
				or(gte(match.scoreBlue, GOAL), gte(match.scoreOrange, GOAL)),
				ids === undefined ? undefined : inArray(match.id, ids),
			),
		)
	const settled = await Promise.allSettled(
		stuck.map(({ id, createdBy }) =>
			finishWonMatch({
				db,
				actor: { id: createdBy, name: AUTOMATIC_ACTOR_NAME },
				id,
			}),
		),
	)
	for (const result of settled) {
		if (result.status === "rejected" && !(result.reason instanceof Refusal)) {
			console.error(result.reason)
		}
	}
	return settled.filter((result) => result.status === "fulfilled").length
}
