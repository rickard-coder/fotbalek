import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { initialsOf } from "../domain/initials"
import { leaderboard } from "../domain/player-stats"
import { loadFinishedMatches } from "./load-finished-matches"

type LoadRankingParams = { db: Db }
type RankPlayersParams = Awaited<ReturnType<typeof loadRanking>>
type ListLeaderboardParams = { db: Db }

export const loadRanking = async ({ db }: LoadRankingParams) => {
	const [players, matches] = await Promise.all([
		db
			.select({
				id: player.id,
				name: player.name,
				hiddenAt: player.hiddenAt,
				deletedAt: player.deletedAt,
			})
			.from(player),
		loadFinishedMatches({ db }),
	])
	const visible = players.filter(
		(found) => found.hiddenAt === null && found.deletedAt === null,
	)
	return { players, visible, matches }
}

export const rankPlayers = ({ visible, matches }: RankPlayersParams) => {
	const names = new Map(visible.map((found) => [found.id, found.name]))
	return leaderboard({ players: visible, matches }).map((row, index) => {
		const name = names.get(row.playerId)!
		return {
			rank: index + 1,
			playerId: row.playerId,
			name,
			initials: initialsOf(name),
			rating: Math.round(row.rating),
			played: row.played,
			won: row.won,
			lost: row.lost,
			form: row.form,
		}
	})
}

export const listLeaderboard = async ({ db }: ListLeaderboardParams) =>
	rankPlayers(await loadRanking({ db }))
