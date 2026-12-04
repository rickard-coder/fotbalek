import { and, eq, inArray, isNull, lt, notExists, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchSegment } from "../db/schema"

type AutoPauseParams = { db: Db; now: number }

const IDLE_MS = 15 * 60 * 1000

export const autoPause = async ({ db, now }: AutoPauseParams) => {
	const lastScoreAt = db
		.select({ at: match.lastScoreAt })
		.from(match)
		.where(eq(match.id, matchSegment.matchId))
	const idleSince = sql<number>`max(${matchSegment.startedAt}, coalesce((${lastScoreAt}), 0))`
	const [, paused] = await db.batch([
		db
			.update(matchSegment)
			.set({ endedAt: idleSince })
			.where(
				and(
					isNull(matchSegment.endedAt),
					inArray(
						matchSegment.matchId,
						db
							.select({ id: match.id })
							.from(match)
							.where(eq(match.status, "live")),
					),
					lt(idleSince, now - IDLE_MS),
				),
			),
		db
			.update(match)
			.set({
				status: "paused",
				version: sql`${match.version} + 1`,
				updatedAt: now,
			})
			.where(
				and(
					eq(match.status, "live"),
					notExists(
						db
							.select({ id: matchSegment.id })
							.from(matchSegment)
							.where(
								and(
									eq(matchSegment.matchId, match.id),
									isNull(matchSegment.endedAt),
								),
							),
					),
				),
			)
			.returning({ id: match.id }),
	])
	return paused.length
}
