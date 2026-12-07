import type { Db } from "../db/get-db"
import { computeRatingHistory } from "../domain/elo"
import { loadRanking } from "./list-leaderboard"

type ListEloHistoryParams = { db: Db }

export const listEloHistory = async ({ db }: ListEloHistoryParams) => {
	const { visible, ranked } = await loadRanking({ db })
	const history = computeRatingHistory({ matches: ranked })
	const visibleIds = new Set(visible.map((found) => found.id))
	const points = history.filter((point) => visibleIds.has(point.playerId))
	const played = new Set(points.map((point) => point.playerId))
	return {
		players: visible
			.filter((found) => played.has(found.id))
			.map((found) => ({ playerId: found.id, name: found.name })),
		points: points.map((point) => ({
			playerId: point.playerId,
			matchId: point.matchId,
			playedAt: point.playedAt,
			rating: Math.round(point.rating),
		})),
	}
}
