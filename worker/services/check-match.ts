import { and, eq, inArray, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, player, tournament } from "../db/schema"
import { checkFinalScore, checkLineup } from "../domain/game-rules"
import { Refusal } from "../refusal"

type CheckSeatsParams = {
	db: Db
	mode: "1v1" | "2v2"
	blue: string[]
	orange: string[]
}
type CheckMatchParams = CheckSeatsParams & {
	scoreBlue: number
	scoreOrange: number
}
type CheckTournamentParams = {
	db: Db
	tournamentId: string | null
	entrantIds: (string | null)[]
}

const TOURNAMENT_MISSING = "Turnaj neexistuje."

export const checkSeats = async ({
	db,
	mode,
	blue,
	orange,
}: CheckSeatsParams) => {
	const lineup = checkLineup({ mode, blue, orange })
	if (!lineup.ok) throw new Refusal(400, lineup.message)
	const playerIds = [...blue, ...orange]
	const found = await db
		.select({ id: player.id })
		.from(player)
		.where(and(inArray(player.id, playerIds), isNull(player.deletedAt)))
	if (found.length !== playerIds.length) {
		throw new Refusal(404, "Hráč neexistuje.")
	}
}

export const checkMatch = async ({
	scoreBlue,
	scoreOrange,
	...seats
}: CheckMatchParams) => {
	const score = checkFinalScore({ scoreBlue, scoreOrange })
	if (!score.ok) throw new Refusal(400, score.message)
	await checkSeats(seats)
}

export const checkTournament = async ({
	db,
	tournamentId,
	entrantIds,
}: CheckTournamentParams) => {
	const given = entrantIds.filter((id) => id !== null)
	if (tournamentId === null) {
		if (given.length > 0) throw new Refusal(404, TOURNAMENT_MISSING)
		return
	}
	const [found, entrants] = await db.batch([
		db
			.select({ id: tournament.id })
			.from(tournament)
			.where(
				and(eq(tournament.id, tournamentId), isNull(tournament.deletedAt)),
			),
		db
			.select({ id: entrant.id })
			.from(entrant)
			.where(
				and(eq(entrant.tournamentId, tournamentId), inArray(entrant.id, given)),
			),
	])
	if (found.length === 0 || entrants.length !== new Set(given).size) {
		throw new Refusal(404, TOURNAMENT_MISSING)
	}
}
