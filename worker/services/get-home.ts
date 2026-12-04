import type { Db } from "../db/get-db"
import { loadRanking, rankPlayers } from "./list-leaderboard"
import { listLiveMatches } from "./list-live-matches"

type GetHomeParams = { db: Db }

const HOME_ROWS = 5

export const getHome = async ({ db }: GetHomeParams) => {
	const [live, ranking] = await Promise.all([
		listLiveMatches({ db }),
		loadRanking({ db }),
	])
	return {
		live,
		leaderboard: rankPlayers(ranking).slice(0, HOME_ROWS),
		playerCount: ranking.visible.length,
	}
}
