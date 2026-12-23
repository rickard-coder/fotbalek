import { and, desc, eq, isNull, ne, sql } from "drizzle-orm"
import type { z } from "zod"
import type { Db } from "../db/get-db"
import { match, matchPlayer, matchSegment } from "../db/schema"
import { sameMembers } from "../domain/same-members"
import type { Actor } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { checkSeats } from "./check-match"
import { getLiveMatch, listLiveMatches } from "./list-live-matches"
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
type Running = NonNullable<
	Awaited<ReturnType<typeof listLiveMatches>>["running"]
>
type IsAskedForParams = { running: Running; asked: StartLiveMatchInput }
type StillRunningParams = { db: Db; id: string | null }

const START_ATTEMPTS = 3

const isAskedFor = ({ running, asked }: IsAskedForParams) => {
	const seated = (side: "blue" | "orange", team: string[]) =>
		sameMembers({ left: running[side].map(({ id }) => id), right: team })
	return (
		running.tournamentId === (asked.tournamentId ?? null) &&
		((seated("blue", asked.blue) && seated("orange", asked.orange)) ||
			(seated("blue", asked.orange) && seated("orange", asked.blue)))
	)
}

// NULL once another match runs than the one seen, which fails the NOT NULL
// version and rolls back the whole batch.
const versionIfStillRunning = ({ db, id }: StillRunningParams) => {
	const running = db
		.select({ id: match.id })
		.from(match)
		.where(and(eq(match.status, "live"), isNull(match.deletedAt)))
		.orderBy(desc(match.updatedAt))
		.limit(1)
	return sql<number>`case when ${running} is ${id} then 1 end`
}

// Null when another match started in the meantime.
const tryStart = async (params: StartLiveMatchParams) => {
	const { db, actor, mode, blue, orange } = params
	const { running } = await listLiveMatches({ db, viewerId: actor.id })
	// Both phones at the table may ask for the same match.
	if (running && isAskedFor({ running, asked: params })) return running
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
	const started = await db
		.batch([
			db.insert(match).values({
				id,
				mode,
				status: "live",
				playedAt: now,
				...placement,
				createdBy: actor.id,
				createdAt: now,
				updatedAt: now,
				version: versionIfStillRunning({ db, id: running?.id ?? null }),
			}),
			...pauseLive({ db, now, matches: ne(match.id, id) }),
			db
				.insert(matchPlayer)
				.values(seatsOf({ matchId: id, mode, blue, orange })),
			db.insert(matchSegment).values({ matchId: id, startedAt: now }),
		])
		.then(
			() => true,
			(error) => {
				if (refuseConflict({ error }) instanceof Refusal) return false
				throw error
			},
		)
	return started ? getLiveMatch({ db, id, viewerId: actor.id }) : null
}

export const startLiveMatch = async (params: StartLiveMatchParams) => {
	await checkSeats(params)
	for (let attempt = 0; attempt < START_ATTEMPTS; attempt++) {
		const started = await tryStart(params)
		if (started) return started
	}
	throw new Refusal(409, STALE_VERSION)
}
