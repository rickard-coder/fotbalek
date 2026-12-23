import type { Db } from "../db/get-db"
import type { MatchMode } from "../domain/game-rules"
import { sameMembers } from "../domain/same-members"
import { tournamentProgress } from "../domain/tournament-progress"
import { Refusal } from "../refusal"
import { loadTournament, TOURNAMENT_MISSING } from "./load-tournament"

type PlaceInTournamentParams = {
	db: Db
	mode: MatchMode
	tournamentId: string | undefined
	blue: string[]
	orange: string[]
	blueEntrantId?: string
	orangeEntrantId?: string
	exceptMatchId?: string
}

export const DOES_NOT_FIT =
	"These opponents have no match to play in this tournament."
export const PAIRING_IN_PLAY = "This match is already being played."
export const NOT_IN_TOURNAMENT = "A 2v1 match can't be in a tournament."

export const NO_PLACEMENT = {
	tournamentId: null,
	stage: null,
	bracketRound: null,
	bracketSlot: null,
	blueEntrantId: null,
	orangeEntrantId: null,
}

export const placeInTournament = async (params: PlaceInTournamentParams) => {
	const { db, mode, tournamentId, blue, orange, exceptMatchId } = params
	if (mode === "2v1" && tournamentId !== undefined) {
		throw new Refusal(409, NOT_IN_TOURNAMENT)
	}
	const given = [params.blueEntrantId, params.orangeEntrantId].filter(
		(id) => id !== undefined,
	)
	if (tournamentId === undefined) {
		if (given.length > 0) throw new Refusal(404, TOURNAMENT_MISSING)
		return NO_PLACEMENT
	}
	const { snapshot, entrants, matches } = await loadTournament({
		db,
		id: tournamentId,
	})
	if (given.some((id) => !entrants.some((listed) => listed.id === id))) {
		throw new Refusal(404, TOURNAMENT_MISSING)
	}
	const [row] = snapshot.rows.tournament
	const { pending } = tournamentProgress({
		format: row.format,
		bracketOrder: row.bracketOrder,
		entrants,
		matches: matches.filter((played) => played.id !== exceptMatchId),
	})
	const entrantOf = (side: string[]) =>
		entrants.find(
			(listed) =>
				listed.removedAt === null &&
				sameMembers({
					left: listed.players.map((seated) => seated.id),
					right: side,
				}),
		)?.id ?? null
	const blueEntrantId = entrantOf(blue)
	const orangeEntrantId = entrantOf(orange)
	const pairing = pending.find((open) =>
		sameMembers({
			left: [open.blueEntrantId, open.orangeEntrantId],
			right: [blueEntrantId, orangeEntrantId],
		}),
	)
	if (
		!pairing ||
		blueEntrantId === null ||
		orangeEntrantId === null ||
		(params.blueEntrantId ?? blueEntrantId) !== blueEntrantId ||
		(params.orangeEntrantId ?? orangeEntrantId) !== orangeEntrantId
	) {
		throw new Refusal(409, DOES_NOT_FIT)
	}
	if (pairing.unfinished) throw new Refusal(409, PAIRING_IN_PLAY)
	return {
		tournamentId,
		stage: pairing.stage,
		bracketRound: pairing.round,
		bracketSlot: pairing.slot,
		blueEntrantId,
		orangeEntrantId,
	}
}
