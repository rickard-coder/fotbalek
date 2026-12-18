import { eq, ne } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchSegment } from "../db/schema"
import { bumpVersion } from "../history/bump-version"
import { refuseConflict } from "../history/refuse-conflict"
import { getLiveRow } from "./check-live-status"
import { getLiveMatch } from "./list-live-matches"
import { pauseLive } from "./pause-match"
import type { Acting } from "./permit"

type ResumeMatchParams = { db: Db; actor: Acting; id: string }

export const resumeMatch = async ({ db, actor, id }: ResumeMatchParams) => {
	const { version } = await getLiveRow({ db, id, allowed: ["paused"] })
	const now = Date.now()
	await db
		.batch([
			...pauseLive({ db, now, matches: ne(match.id, id) }),
			db
				.update(match)
				.set({
					status: "live",
					updatedAt: now,
					version: bumpVersion({ column: match.version, from: version }),
				})
				.where(eq(match.id, id)),
			db.insert(matchSegment).values({ matchId: id, startedAt: now }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return getLiveMatch({ db, id, viewerId: actor.id })
}
