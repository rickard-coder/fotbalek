import { and, eq, isNull } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import { canChangeMatch } from "../domain/permissions"
import { checkDuration, checkPlayedAt } from "../domain/played-at"
import { normaliseRoleSwaps } from "../domain/role-swaps"
import { sameMembers } from "../domain/same-members"
import { describeEdit } from "../history/describe-edit"
import { describeMatch } from "../history/describe-match"
import { changeInsert } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { type MatchSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { checkMatch, checkSwaps } from "./check-match"
import { getFinishedMatch } from "./get-finished-match"
import { idInput } from "./input-bounds"
import { type Acting, matchFactsOf, permit } from "./permit"
import { placeInTournament } from "./place-in-tournament"
import { planTournamentEdit } from "./plan-tournament-edit"
import { durationMsOf, recordMatchInput } from "./record-match"
import { lineupOf, seatsOf } from "./seats-of"

export const editMatchInput = recordMatchInput.partial().extend({
	durationMinutes: z.number().int().positive().nullable().optional(),
	tournamentId: idInput.nullable().optional(),
	version: z.number().int(),
})

export type EditMatchInput = z.infer<typeof editMatchInput>
type EditMatchParams = EditMatchInput & { db: Db; actor: Acting; id: string }
type ShownTournamentIdParams = { db: Db; id: string | null }

// A deleted tournament keeps its matches until the purge; an edit sees them in none.
const shownTournamentId = async ({ db, id }: ShownTournamentIdParams) => {
	if (id === null) return null
	const shown = await db
		.select({ id: tournament.id })
		.from(tournament)
		.where(and(eq(tournament.id, id), isNull(tournament.deletedAt)))
		.get()
	return shown ? id : null
}

export const editMatch = async (params: EditMatchParams) => {
	const { db, actor, id, version } = params
	const now = Date.now()
	const before = await getFinishedMatch({ db, id })
	permit(canChangeMatch({ viewer: actor, match: matchFactsOf(before), now }))
	if (before.version !== version) throw new Refusal(409, STALE_VERSION)
	if (params.playedAt !== undefined) {
		checkPlayedAt({
			playedAt: params.playedAt,
			now,
			admin: actor.role === "admin",
		})
	}
	checkDuration(params.durationMinutes)
	const [row] = before.rows.match
	const seated = lineupOf(before.rows.matchPlayer)
	const blue = params.blue ?? seated.blue
	const orange = params.orange ?? seated.orange
	const scored = {
		...row,
		mode: params.mode ?? row.mode,
		scoreBlue: params.scoreBlue ?? row.scoreBlue,
		scoreOrange: params.scoreOrange ?? row.scoreOrange,
		playedAt: params.playedAt ?? row.playedAt,
		durationMs:
			params.durationMinutes === undefined
				? row.durationMs
				: durationMsOf(params.durationMinutes),
		// Swaps the edit leaves out are kept as the live match would keep them,
		// so ones stored before the rules (a pair that cancels, one at 10) do
		// not block an edit of something else.
		roleSwaps:
			params.roleSwaps ??
			normaliseRoleSwaps({
				swaps: row.roleSwaps,
				scoreBlue: row.scoreBlue,
				scoreOrange: row.scoreOrange,
			}),
		updatedAt: now,
	}
	await checkMatch({
		db,
		...scored,
		blue,
		orange,
		keepHidden: [...seated.blue, ...seated.orange],
		stored: row,
	})
	// A side left out keeps its stored seats, so a match from before positions
	// does not get them guessed from its seat order.
	const seats = seatsOf({ matchId: id, mode: scored.mode, blue, orange }).map(
		(seat) =>
			params[seat.side] === undefined
				? before.rows.matchPlayer.find(
						(kept) =>
							kept.side === seat.side && kept.position === seat.position,
					)!
				: seat,
	)
	checkSwaps({ ...scored, seats, swaps: scored.roleSwaps })
	const storedTournamentId = await shownTournamentId({
		db,
		id: row.tournamentId,
	})
	const tournamentId =
		params.tournamentId === undefined ? storedTournamentId : params.tournamentId
	const lineupChanged = !(
		sameMembers({ left: blue, right: seated.blue }) &&
		sameMembers({ left: orange, right: seated.orange })
	)
	// A new lineup is placed again, which takes a match of a deleted tournament out of it.
	const replaced =
		tournamentId !== storedTournamentId ||
		(params.blueEntrantId ?? row.blueEntrantId) !== row.blueEntrantId ||
		(params.orangeEntrantId ?? row.orangeEntrantId) !== row.orangeEntrantId ||
		(row.tournamentId !== null && lineupChanged)
	const edited = {
		...scored,
		...(replaced
			? await placeInTournament({
					db,
					mode: scored.mode,
					tournamentId: tournamentId ?? undefined,
					blue,
					orange,
					blueEntrantId: params.blueEntrantId,
					orangeEntrantId: params.orangeEntrantId,
					exceptMatchId: id,
				})
			: {}),
	}
	const tournamentPlan = await planTournamentEdit({
		db,
		before: row,
		after: edited,
	})
	const after = {
		entity: "match",
		version: version + 1,
		rows: {
			match: [edited],
			matchPlayer: seats,
			matchSegment: before.rows.matchSegment,
		},
	} satisfies MatchSnapshot
	const description = await describeMatch({ db, ...edited, blue, orange })
	const changed = describeEdit({
		before: { ...row, tournamentId: storedTournamentId, ...seated },
		after: { ...edited, blue, orange },
	})
	await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "update",
				summary: `Edited match ${description}${changed}${tournamentPlan.note}`,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: version }),
			...tournamentPlan.writes,
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { id, version: after.version }
}
