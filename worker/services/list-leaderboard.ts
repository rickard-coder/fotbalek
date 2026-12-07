import { sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { change, player } from "../db/schema"
import { computeRatings, type FinishedMatch } from "../domain/elo"
import { initialsOf } from "../domain/initials"
import { isRanked, leaderboard } from "../domain/player-stats"
import { loadFinishedMatches } from "./load-finished-matches"

type LoadRankingParams = { db: Db }
type RankPlayersParams = {
	visible: { id: string; name: string }[]
	matches: FinishedMatch[]
}
type ListLeaderboardParams = { db: Db }
type Ranking = Awaited<ReturnType<typeof readRanking>>

let cached: { version: number; ranking: Ranking } | undefined

const rankPlayers = ({ visible, matches }: RankPlayersParams) => {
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

const readRanking = async ({ db }: LoadRankingParams) => {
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
	const ranked = matches.filter(isRanked)
	return {
		players,
		visible,
		matches,
		ranked,
		...computeRatings({ matches: ranked }),
		rows: rankPlayers({ visible, matches: ranked }),
	}
}

// Every write that can move the ranking logs a change row, so the newest one versions it.
const dataVersion = async ({ db }: LoadRankingParams) =>
	(
		await db
			.select({ version: sql<number | null>`max(rowid)` })
			.from(change)
			.get()
	)?.version ?? 0

export const loadRanking = async ({ db }: LoadRankingParams) => {
	const version = await dataVersion({ db })
	if (cached?.version === version) return cached.ranking
	const ranking = await readRanking({ db })
	cached = { version, ranking }
	return ranking
}

export const listLeaderboard = async ({ db }: ListLeaderboardParams) =>
	(await loadRanking({ db })).rows
