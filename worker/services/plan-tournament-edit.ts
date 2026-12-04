import { eq, inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import { bracketSeeds, canEditBracketResult } from "../domain/bracket"
import { sameMembers } from "../domain/same-members"
import {
	type ProgressMatch,
	tournamentProgress,
} from "../domain/tournament-progress"
import { bumpVersion } from "../history/bump-version"
import { Refusal } from "../refusal"
import { loadTournaments } from "./load-tournament"

type TournamentMatch = ProgressMatch & { tournamentId: string | null }
type PlanTournamentEditParams = {
	db: Db
	before: TournamentMatch | null
	after: TournamentMatch | null
}

export const BRACKET_STANDS = "Na tomhle výsledku stojí další zápas pavouka."

const winnerOf = (played: TournamentMatch) =>
	played.scoreBlue > played.scoreOrange
		? played.blueEntrantId
		: played.orangeEntrantId

export const planTournamentEdit = async ({
	db,
	before,
	after,
}: PlanTournamentEditParams) => {
	const ids = [
		before?.tournamentId ?? null,
		after?.tournamentId ?? null,
	].filter((id) => id !== null)
	const loaded =
		ids.length === 0
			? []
			: await loadTournaments({ db, which: inArray(tournament.id, ids) })
	const resets = loaded.flatMap(({ snapshot, entrants, matches, progress }) => {
		const [row] = snapshot.rows.tournament
		const others = matches.filter((played) => played.id !== before?.id)
		const kept = after?.tournamentId === row.id ? after : null
		const edited = tournamentProgress({
			format: row.format,
			bracketOrder: row.bracketOrder,
			entrants,
			matches: kept ? [...others, kept] : others,
		})
		const occupied = progress.bracket.map((slot) => ({
			...slot,
			matchId:
				slot.matchId ??
				others.find(
					(played) =>
						played.stage === "bracket" &&
						played.bracketRound === slot.round &&
						played.bracketSlot === slot.slot,
				)?.id ??
				null,
		}))
		const sameSlot =
			kept?.stage === "bracket" &&
			kept.bracketRound === before?.bracketRound &&
			kept.bracketSlot === before?.bracketSlot
		const keepsBracket =
			before?.tournamentId !== row.id ||
			before.stage !== "bracket" ||
			canEditBracketResult({
				slots: occupied,
				matchId: before.id,
				newWinner: sameSlot && kept ? winnerOf(kept) : null,
			})
		const automatic = (standings: typeof edited.standings) =>
			bracketSeeds({
				format: row.format,
				entrants,
				groupStandings: standings,
				bracketOrder: null,
			})
		const keepsSeeds =
			!progress.bracketStarted ||
			(row.bracketOrder === null
				? progress.seeds.join() === edited.seeds.join()
				: sameMembers({
						left: automatic(progress.standings),
						right: automatic(edited.standings),
					}))
		if (!keepsBracket || !keepsSeeds) throw new Refusal(409, BRACKET_STANDS)
		const staleOrder =
			row.format === "group_knockout" &&
			row.bracketOrder !== null &&
			!progress.bracketStarted &&
			!sameMembers({
				left: row.bracketOrder,
				right: automatic(edited.standings),
			})
		return staleOrder
			? [{ id: row.id, name: row.name, from: snapshot.version }]
			: []
	})
	return {
		writes: resets.map(({ id, from }) =>
			db
				.update(tournament)
				.set({
					bracketOrder: null,
					version: bumpVersion({ column: tournament.version, from }),
				})
				.where(eq(tournament.id, id)),
		),
		note: resets
			.map(({ name }) => `; turnaj ${name}: zrušeno ruční pořadí pavouka`)
			.join(""),
	}
}
