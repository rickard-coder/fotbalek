import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchSegment } from "../db/schema"
import { getLiveRow } from "./check-live-status"
import { getLiveMatch } from "./list-live-matches"
import type { Acting } from "./permit"

type PauseLiveParams = { db: Db; now: number; matches?: SQL }
type PauseMatchParams = { db: Db; actor: Acting; id: string }

export const pauseLive = ({ db, now, matches }: PauseLiveParams) => {
	const running = and(eq(match.status, "live"), matches)
	return [
		db
			.update(matchSegment)
			.set({ endedAt: now })
			.where(
				and(
					isNull(matchSegment.endedAt),
					inArray(
						matchSegment.matchId,
						db.select({ id: match.id }).from(match).where(running),
					),
				),
			),
		db
			.update(match)
			.set({
				status: "paused",
				version: sql`${match.version} + 1`,
				updatedAt: now,
			})
			.where(running),
	] as const
}

export const pauseMatch = async ({ db, actor, id }: PauseMatchParams) => {
	await getLiveRow({ db, id, allowed: ["live"] })
	await db.batch(pauseLive({ db, now: Date.now(), matches: eq(match.id, id) }))
	return getLiveMatch({ db, id, viewerId: actor.id })
}
