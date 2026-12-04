import type { z } from "zod"
import type { Db } from "../db/get-db"
import { match, matchPlayer, matchSegment } from "../db/schema"
import type { Actor } from "../history/record-change"
import { checkSeats, checkTournament } from "./check-match"
import { getLiveMatch } from "./list-live-matches"
import { pauseLive } from "./pause-match"
import { recordMatchInput } from "./record-match"
import { seatsOf } from "./seats-of"

export const startLiveMatchInput = recordMatchInput.pick({
	mode: true,
	blue: true,
	orange: true,
	tournamentId: true,
	blueEntrantId: true,
	orangeEntrantId: true,
})

export type StartLiveMatchInput = z.infer<typeof startLiveMatchInput>
type StartLiveMatchParams = StartLiveMatchInput & { db: Db; actor: Actor }

export const startLiveMatch = async (params: StartLiveMatchParams) => {
	const { db, actor, mode, blue, orange } = params
	await checkSeats({ db, mode, blue, orange })
	const tournamentId = params.tournamentId ?? null
	const blueEntrantId = params.blueEntrantId ?? null
	const orangeEntrantId = params.orangeEntrantId ?? null
	await checkTournament({
		db,
		tournamentId,
		entrantIds: [blueEntrantId, orangeEntrantId],
	})
	const now = Date.now()
	const id = crypto.randomUUID()
	await db.batch([
		...pauseLive({ db, now }),
		db.insert(match).values({
			id,
			mode,
			status: "live",
			playedAt: now,
			tournamentId,
			blueEntrantId,
			orangeEntrantId,
			createdBy: actor.id,
			createdAt: now,
			updatedAt: now,
		}),
		db.insert(matchPlayer).values(seatsOf({ matchId: id, blue, orange })),
		db.insert(matchSegment).values({ matchId: id, startedAt: now }),
	])
	return getLiveMatch({ db, id })
}
