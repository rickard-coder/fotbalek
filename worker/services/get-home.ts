import type { Db } from "../db/get-db"
import { loadRanking, rankPlayers } from "./list-leaderboard"

type GetHomeParams = { db: Db }

const HOME_ROWS = 5

export const getHome = async ({ db }: GetHomeParams) => {
	const ranking = await loadRanking({ db })
	return {
		leaderboard: rankPlayers(ranking).slice(0, HOME_ROWS),
		playerCount: ranking.visible.length,
	}
}
