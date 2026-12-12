import type { Db } from "../db/get-db"
import { inPlayOrder, START_RATING } from "../domain/elo"
import { initialsOf } from "../domain/initials"
import { handicapRecord, playerStats } from "../domain/player-stats"
import { positionStats, type Role } from "../domain/positions"
import { Refusal } from "../refusal"
import { loadRanking } from "./list-leaderboard"

type GetPlayerProfileParams = { db: Db; id: string }
type PlayerRef = { playerId: string }

const RECENT_LENGTH = 3

export const getPlayerProfile = async ({ db, id }: GetPlayerProfileParams) => {
	const { players, matches, ranked, ratings, deltas, rows } = await loadRanking(
		{ db },
	)
	const found = players.find(
		(candidate) => candidate.id === id && candidate.deletedAt === null,
	)
	if (!found) throw new Refusal(404, "Hráč neexistuje.")
	const names = new Map(players.map((known) => [known.id, known.name]))
	const seated = (playerIds: string[], roles: Record<string, Role>) =>
		playerIds.map((playerId) => ({
			id: playerId,
			name: names.get(playerId)!,
			role: roles[playerId] ?? null,
		}))
	const named = <Ref extends PlayerRef>(ref: Ref | null) =>
		ref && { ...ref, name: names.get(ref.playerId)! }
	const stats = playerStats({ playerId: id, matches: ranked, ratings, deltas })
	const recent = inPlayOrder(matches)
		.filter((played) => [...played.blue, ...played.orange].includes(id))
		.slice(-RECENT_LENGTH)
		.toReversed()
	return {
		playerId: id,
		name: found.name,
		initials: initialsOf(found.name),
		rank: rows.find((row) => row.playerId === id)?.rank ?? null,
		rating: Math.round(ratings.get(id) ?? START_RATING),
		...stats,
		eloHistory: stats.eloHistory.map((rating) => Math.round(rating)),
		bestTeammate: named(stats.bestTeammate),
		toughestOpponent: named(stats.toughestOpponent),
		handicap: handicapRecord({ playerId: id, matches }),
		positions: positionStats({ playerId: id, matches: ranked }),
		recent: recent.map((played) => ({
			id: played.id,
			mode: played.mode,
			playedAt: played.playedAt,
			scoreBlue: played.scoreBlue,
			scoreOrange: played.scoreOrange,
			durationMs: played.durationMs,
			won: played.blue.includes(id) === played.scoreBlue > played.scoreOrange,
			blue: seated(played.blue, played.roles),
			orange: seated(played.orange, played.roles),
			roleSwaps: played.swaps,
		})),
	}
}
