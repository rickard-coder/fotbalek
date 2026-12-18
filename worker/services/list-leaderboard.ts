import { sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change, match, player } from "../db/schema"
import { computeRatings } from "../domain/elo"
import type { MatchMode } from "../domain/game-rules"
import { initialsOf } from "../domain/initials"
import { leaderboard } from "../domain/player-stats"
import type { PositionedMatch } from "../domain/positions"
import { loadFinishedMatches } from "./load-finished-matches"

// Every rating belongs to one league: the finished matches of one mode.
export const leagueInput = z.object({
	mode: z.enum(match.mode.enumValues).default("1v1"),
})

export type LeagueInput = z.infer<typeof leagueInput>

type LoadRankingParams = { db: Db }
type LeagueParams = {
	visible: { id: string; name: string }[]
	matches: PositionedMatch[]
}
type ListLeaderboardParams = LeagueInput & { db: Db }
export type Ranking = Awaited<ReturnType<typeof readRanking>>

let cached: { version: number; ranking: Ranking } | undefined

const rankPlayers = ({ visible, matches }: LeagueParams) => {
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

const leagueOf = ({ visible, matches }: LeagueParams) => ({
	matches,
	...computeRatings({ matches }),
	rows: rankPlayers({ visible, matches }),
})

export type League = ReturnType<typeof leagueOf>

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
	const leagueIn = (mode: MatchMode) =>
		leagueOf({
			visible,
			matches: matches.filter((found) => found.mode === mode),
		})
	return {
		players,
		visible,
		matches,
		leagues: {
			"1v1": leagueIn("1v1"),
			"2v2": leagueIn("2v2"),
			"2v1": leagueIn("2v1"),
		} satisfies Record<MatchMode, League>,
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

export const listLeaderboard = async ({ db, mode }: ListLeaderboardParams) => {
	const { rows, matches } = (await loadRanking({ db })).leagues[mode]
	return { rows, matchCount: matches.length }
}
