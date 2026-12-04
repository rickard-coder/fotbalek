import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import { canEditBracketResult } from "../domain/bracket"
import {
	type ProgressMatch,
	tournamentProgress,
} from "../domain/tournament-progress"
import { Refusal } from "../refusal"
import { loadTournaments } from "./load-tournament"

type TournamentMatch = ProgressMatch & { tournamentId: string | null }
type CheckTournamentEditParams = {
	db: Db
	before: TournamentMatch
	after: TournamentMatch | null
}

export const BRACKET_STANDS = "Na tomhle výsledku stojí další zápas pavouka."

const winnerOf = (played: TournamentMatch) =>
	played.scoreBlue > played.scoreOrange
		? played.blueEntrantId
		: played.orangeEntrantId

export const checkTournamentEdit = async ({
	db,
	before,
	after,
}: CheckTournamentEditParams) => {
	const ids = [before.tournamentId, after?.tournamentId ?? null].filter(
		(id) => id !== null,
	)
	if (ids.length === 0) return
	const loaded = await loadTournaments({
		db,
		which: inArray(tournament.id, ids),
	})
	for (const { snapshot, entrants, matches, progress } of loaded) {
		const [row] = snapshot.rows.tournament
		const others = matches.filter((played) => played.id !== before.id)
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
			kept.bracketRound === before.bracketRound &&
			kept.bracketSlot === before.bracketSlot
		const keepsBracket =
			before.tournamentId !== row.id ||
			before.stage !== "bracket" ||
			canEditBracketResult({
				slots: occupied,
				matchId: before.id,
				newWinner: sameSlot && kept ? winnerOf(kept) : null,
			})
		const keepsSeeds =
			!progress.bracketStarted || progress.seeds.join() === edited.seeds.join()
		if (!keepsBracket || !keepsSeeds) throw new Refusal(409, BRACKET_STANDS)
	}
}
