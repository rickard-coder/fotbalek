import type { Db } from "../db/get-db"
import {
	computePositionRatings,
	type PositionRating,
} from "../domain/positions"
import { loadRanking } from "./list-leaderboard"

type ListPositionEloParams = { db: Db }
type RankPositionParams = {
	visible: { id: string; name: string }[]
	ratings: Map<string, PositionRating>
}

const rankPosition = ({ visible, ratings }: RankPositionParams) =>
	visible
		.flatMap((found) => {
			const held = ratings.get(found.id)
			return held ? [{ ...held, playerId: found.id, name: found.name }] : []
		})
		.toSorted(
			(x, y) =>
				y.rating - x.rating ||
				y.played - x.played ||
				x.name.localeCompare(y.name, "cs"),
		)
		.map((row) => ({
			playerId: row.playerId,
			name: row.name,
			rating: Math.round(row.rating),
			played: row.played,
		}))

export const listPositionElo = async ({ db }: ListPositionEloParams) => {
	const { visible, ranked } = await loadRanking({ db })
	const { defense, attack } = computePositionRatings({ matches: ranked })
	return {
		defense: rankPosition({ visible, ratings: defense }),
		attack: rankPosition({ visible, ratings: attack }),
	}
}
