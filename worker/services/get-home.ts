import type { Db } from "../db/get-db"
import { type LeagueInput, loadRanking } from "./list-leaderboard"

type GetHomeParams = LeagueInput & { db: Db }

const HOME_ROWS = 5

export const getHome = async ({ db, mode }: GetHomeParams) => {
	const { rows, matches } = (await loadRanking({ db })).leagues[mode]
	return {
		leaderboard: rows.slice(0, HOME_ROWS),
		playerCount: rows.length,
		matchCount: matches.length,
	}
}
