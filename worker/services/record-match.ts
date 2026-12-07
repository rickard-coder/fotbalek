import { z } from "zod"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import { describeMatch } from "../history/describe-match"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import type { MatchSnapshot } from "../history/snapshots"
import { checkMatch } from "./check-match"
import { placeInTournament } from "./place-in-tournament"
import { planTournamentEdit } from "./plan-tournament-edit"
import { seatsOf } from "./seats-of"

export const recordMatchInput = z.object({
	mode: z.enum(match.mode.enumValues),
	blue: z.array(z.string().min(1)),
	orange: z.array(z.string().min(1)),
	scoreBlue: z.number().int(),
	scoreOrange: z.number().int(),
	playedAt: z.number().int().optional(),
	durationMinutes: z.number().int().positive().optional(),
	tournamentId: z.string().min(1).optional(),
	blueEntrantId: z.string().min(1).optional(),
	orangeEntrantId: z.string().min(1).optional(),
})

export type RecordMatchInput = z.infer<typeof recordMatchInput>
type RecordMatchParams = RecordMatchInput & { db: Db; actor: Actor }

const MINUTE_MS = 60_000

export const durationMsOf = (minutes: number | null) =>
	minutes === null ? null : minutes * MINUTE_MS

export const recordMatch = async (params: RecordMatchParams) => {
	const { db, actor, mode, blue, orange, scoreBlue, scoreOrange } = params
	await checkMatch({ db, mode, blue, orange, scoreBlue, scoreOrange })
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
	const after = {
		entity: "match",
		version: 1,
		rows: {
			match: [
				{
					id,
					mode,
					status: "finished",
					scoreBlue,
					scoreOrange,
					goalLog: [],
					lastScoreAt: null,
					playedAt: params.playedAt ?? now,
					durationMs: durationMsOf(params.durationMinutes ?? null),
					...placement,
					createdBy: actor.id,
					createdAt: now,
					updatedAt: now,
					deletedAt: null,
				},
			],
			matchPlayer: seatsOf({ matchId: id, blue, orange }),
			matchSegment: [],
		},
	} satisfies MatchSnapshot
	const description = await describeMatch({
		db,
		blue,
		orange,
		scoreBlue,
		scoreOrange,
	})
	const tournamentPlan = await planTournamentEdit({
		db,
		before: null,
		after: after.rows.match[0],
	})
	await db
		.batch([
			db
				.insert(match)
				.values({ ...after.rows.match[0], version: after.version }),
			db.insert(matchPlayer).values(after.rows.matchPlayer),
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "create",
				summary: `Zapsán zápas ${description}${tournamentPlan.note}`,
				before: null,
				after,
			}),
			...tournamentPlan.writes,
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { id }
}
