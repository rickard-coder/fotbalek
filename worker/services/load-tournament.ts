import { and, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, match, player, tournament } from "../db/schema"
import { entrantLabel } from "../domain/entrant-label"
import { tournamentProgress } from "../domain/tournament-progress"
import type { TournamentSnapshot } from "../history/tournament-snapshot"
import { Refusal } from "../refusal"

type LoadTournamentsParams = { db: Db; which?: SQL }
type LoadTournamentParams = { db: Db; id: string }

export const TOURNAMENT_MISSING = "This tournament doesn't exist."
export const BRACKET_STARTED = "The bracket has already started."

export const loadTournaments = async ({ db, which }: LoadTournamentsParams) => {
	const shown = and(isNull(tournament.deletedAt), which)
	const shownIds = db
		.select({ id: tournament.id })
		.from(tournament)
		.where(shown)
	const [tournaments, entrants, matches, players] = await db.batch([
		db
			.select()
			.from(tournament)
			.where(shown)
			.orderBy(desc(tournament.createdAt)),
		db
			.select()
			.from(entrant)
			.where(inArray(entrant.tournamentId, shownIds))
			.orderBy(entrant.seed),
		db
			.select({
				id: match.id,
				tournamentId: match.tournamentId,
				status: match.status,
				stage: match.stage,
				bracketRound: match.bracketRound,
				bracketSlot: match.bracketSlot,
				blueEntrantId: match.blueEntrantId,
				orangeEntrantId: match.orangeEntrantId,
				scoreBlue: match.scoreBlue,
				scoreOrange: match.scoreOrange,
				playedAt: match.playedAt,
			})
			.from(match)
			.where(
				and(isNull(match.deletedAt), inArray(match.tournamentId, shownIds)),
			)
			.orderBy(match.playedAt),
		db
			.selectDistinct({ id: player.id, name: player.name })
			.from(player)
			.innerJoin(
				entrant,
				or(eq(entrant.playerAId, player.id), eq(entrant.playerBId, player.id)),
			)
			.where(inArray(entrant.tournamentId, shownIds)),
	])
	const names = new Map(players.map(({ id, name }) => [id, name]))
	return tournaments.map(({ version, ...row }) => {
		const own = entrants.filter((listed) => listed.tournamentId === row.id)
		const seatedIn = (listed: (typeof own)[number]) =>
			[listed.playerAId, listed.playerBId]
				.filter((id) => id !== null)
				.map((id) => ({ id, name: names.get(id) ?? "" }))
		const shown = own
			.filter((listed) => listed.removedAt === null)
			.flatMap((listed) => seatedIn(listed).map(({ name }) => name))
		const labelled = own.map((listed) => {
			const seated = seatedIn(listed)
			return {
				...listed,
				players: seated,
				label: entrantLabel({
					names: seated.map(({ name }) => name),
					among: shown,
				}),
			}
		})
		const ownMatches = matches.filter(
			(played) => played.tournamentId === row.id,
		)
		return {
			snapshot: {
				entity: "tournament",
				version,
				rows: { tournament: [row], entrant: own },
			} satisfies TournamentSnapshot,
			entrants: labelled,
			matches: ownMatches,
			progress: tournamentProgress({
				format: row.format,
				bracketOrder: row.bracketOrder,
				entrants: labelled,
				matches: ownMatches,
			}),
		}
	})
}

export const loadTournament = async ({ db, id }: LoadTournamentParams) => {
	const [found] = await loadTournaments({
		db,
		which: eq(tournament.id, id),
	})
	if (!found) throw new Refusal(404, TOURNAMENT_MISSING)
	return found
}
