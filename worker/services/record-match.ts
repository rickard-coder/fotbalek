import { z } from "zod"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import { checkDuration, checkPlayedAt } from "../domain/played-at"
import { MAX_ROLE_SWAPS } from "../domain/role-swaps"
import { describeMatch } from "../history/describe-match"
import { changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import type { MatchSnapshot } from "../history/snapshots"
import { checkMatch, checkSwaps } from "./check-match"
import { idInput, teamInput } from "./input-bounds"
import type { Acting } from "./permit"
import { placeInTournament } from "./place-in-tournament"
import { planTournamentEdit } from "./plan-tournament-edit"
import { seatsOf } from "./seats-of"

export const recordMatchInput = z.object({
	mode: z.enum(match.mode.enumValues),
	blue: teamInput,
	orange: teamInput,
	scoreBlue: z.number().int(),
	scoreOrange: z.number().int(),
	playedAt: z.number().int().optional(),
	durationMinutes: z.number().int().positive().optional(),
	tournamentId: idInput.optional(),
	blueEntrantId: idInput.optional(),
	orangeEntrantId: idInput.optional(),
	roleSwaps: z
		.array(
			z.object({
				side: z.enum(matchPlayer.side.enumValues),
				scoreBlue: z.number().int(),
				scoreOrange: z.number().int(),
			}),
		)
		.max(MAX_ROLE_SWAPS)
		.optional(),
})

export type RecordMatchInput = z.infer<typeof recordMatchInput>
type RecordMatchParams = RecordMatchInput & { db: Db; actor: Acting }

const MINUTE_MS = 60_000

export const durationMsOf = (minutes: number | null) =>
	minutes === null ? null : minutes * MINUTE_MS

export const recordMatch = async (params: RecordMatchParams) => {
	const { db, actor, mode, blue, orange, scoreBlue, scoreOrange } = params
	const now = Date.now()
	const playedAt = params.playedAt ?? now
	checkPlayedAt({ playedAt, now, admin: actor.role === "admin" })
	checkDuration(params.durationMinutes)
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
	const id = crypto.randomUUID()
	const seats = seatsOf({ matchId: id, mode, blue, orange })
	const roleSwaps = params.roleSwaps ?? []
	checkSwaps({ seats, scoreBlue, scoreOrange, swaps: roleSwaps })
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
					roleSwaps,
					lastScoreAt: null,
					playedAt,
					durationMs: durationMsOf(params.durationMinutes ?? null),
					...placement,
					createdBy: actor.id,
					createdAt: now,
					updatedAt: now,
					deletedAt: null,
				},
			],
			matchPlayer: seats,
			matchSegment: [],
		},
	} satisfies MatchSnapshot
	const description = await describeMatch({
		db,
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		roleSwaps,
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
				summary: `Recorded match ${description}${tournamentPlan.note}`,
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
