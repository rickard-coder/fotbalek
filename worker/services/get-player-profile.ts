import type { Db } from "../db/get-db"
import { inPlayOrder, START_RATING } from "../domain/elo"
import { initialsOf } from "../domain/initials"
import { playerStats } from "../domain/player-stats"
import {
	type PositionedMatch,
	positionStats,
	type Role,
} from "../domain/positions"
import { Refusal } from "../refusal"
import { type LeagueInput, loadRanking } from "./list-leaderboard"
import { matchRatingChange } from "./rating-changes"

type GetPlayerProfileParams = LeagueInput & { db: Db; id: string }
type PlayerRef = { playerId: string }

const RECENT_LENGTH = 3

export const getPlayerProfile = async ({
	db,
	id,
	mode,
}: GetPlayerProfileParams) => {
	const ranking = await loadRanking({ db })
	const { players, matches, leagues } = ranking
	const league = leagues[mode]
	const { ratings, deltas, rows } = league
	const found = players.find(
		(candidate) => candidate.id === id && candidate.deletedAt === null,
	)
	if (!found) throw new Refusal(404, "This player doesn't exist.")
	const names = new Map(players.map((known) => [known.id, known.name]))
	const seated = (playerIds: string[], roles: Record<string, Role>) =>
		playerIds.map((playerId) => ({
			id: playerId,
			name: names.get(playerId)!,
			role: roles[playerId] ?? null,
		}))
	const named = <Ref extends PlayerRef>(ref: Ref | null) =>
		ref && { ...ref, name: names.get(ref.playerId)! }
	// This player's own change, from the league of the match's mode.
	const ownChange = (played: PositionedMatch) => {
		const change = matchRatingChange({ ranking, match: played })
		return change && (played.blue.includes(id) ? change.blue : change.orange)
	}
	const stats = playerStats({
		playerId: id,
		matches: league.matches,
		ratings,
		deltas,
	})
	// Recent matches span every league; each carries its mode.
	const recent = inPlayOrder(matches)
		.filter((played) => [...played.blue, ...played.orange].includes(id))
		.slice(-RECENT_LENGTH)
		.toReversed()
	return {
		playerId: id,
		name: found.name,
		initials: initialsOf(found.name),
		mode,
		rank: rows.find((row) => row.playerId === id)?.rank ?? null,
		leagueSize: rows.length,
		rating: Math.round(ratings.get(id) ?? START_RATING),
		...stats,
		eloHistory: stats.eloHistory.map((rating) => Math.round(rating)),
		bestTeammate: named(stats.bestTeammate),
		toughestOpponent: named(stats.toughestOpponent),
		positions: positionStats({ playerId: id, matches: league.matches }),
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
			ratingChange: ownChange(played),
		})),
	}
}
