import type { Db } from "../db/get-db"
import { computeRatings, inPlayOrder, START_RATING } from "../domain/elo"
import { initialsOf } from "../domain/initials"
import { playerStats } from "../domain/player-stats"
import { Refusal } from "../refusal"
import { loadRanking, rankPlayers } from "./list-leaderboard"

type GetPlayerProfileParams = { db: Db; id: string }
type PlayerRef = { playerId: string }

const RECENT_LENGTH = 3

export const getPlayerProfile = async ({ db, id }: GetPlayerProfileParams) => {
	const ranking = await loadRanking({ db })
	const { players, matches } = ranking
	const found = players.find(
		(candidate) => candidate.id === id && candidate.deletedAt === null,
	)
	if (!found) throw new Refusal(404, "Hráč neexistuje.")
	const names = new Map(players.map((known) => [known.id, known.name]))
	const seated = (playerIds: string[]) =>
		playerIds.map((playerId) => ({ id: playerId, name: names.get(playerId)! }))
	const named = <Ref extends PlayerRef>(ref: Ref | null) =>
		ref && { ...ref, name: names.get(ref.playerId)! }
	const { ratings, deltas } = computeRatings({ matches })
	const stats = playerStats({ playerId: id, matches, ratings, deltas })
	const recent = inPlayOrder(matches)
		.filter((played) => [...played.blue, ...played.orange].includes(id))
		.slice(-RECENT_LENGTH)
		.toReversed()
	return {
		playerId: id,
		name: found.name,
		initials: initialsOf(found.name),
		rank: rankPlayers(ranking).find((row) => row.playerId === id)?.rank ?? null,
		rating: Math.round(ratings.get(id) ?? START_RATING),
		...stats,
		eloHistory: stats.eloHistory.map((rating) => Math.round(rating)),
		bestTeammate: named(stats.bestTeammate),
		toughestOpponent: named(stats.toughestOpponent),
		recent: recent.map((played) => ({
			id: played.id,
			mode: played.mode,
			playedAt: played.playedAt,
			scoreBlue: played.scoreBlue,
			scoreOrange: played.scoreOrange,
			durationMs: played.durationMs,
			won: played.blue.includes(id) === played.scoreBlue > played.scoreOrange,
			blue: seated(played.blue),
			orange: seated(played.orange),
		})),
	}
}
