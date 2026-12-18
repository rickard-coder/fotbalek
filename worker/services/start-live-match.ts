import type { z } from "zod"
import type { Db } from "../db/get-db"
import { match, matchPlayer, matchSegment } from "../db/schema"
import type { Actor } from "../history/record-change"
import { checkSeats } from "./check-match"
import { getLiveMatch } from "./list-live-matches"
import { pauseLive } from "./pause-match"
import { placeInTournament } from "./place-in-tournament"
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
	const placement = await placeInTournament({
		db,
		mode,
		tournamentId: params.tournamentId,
		blue,
		orange,
		blueEntrantId: params.blueEntrantId,
		orangeEntrantId: params.orangeEntrantId,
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
			...placement,
			createdBy: actor.id,
			createdAt: now,
			updatedAt: now,
		}),
		db.insert(matchPlayer).values(seatsOf({ matchId: id, mode, blue, orange })),
		db.insert(matchSegment).values({ matchId: id, startedAt: now }),
	])
	return getLiveMatch({ db, id, viewerId: actor.id })
}
