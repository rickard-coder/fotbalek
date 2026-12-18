import type { Db } from "../db/get-db"
import { type LeagueInput, loadRanking } from "./list-leaderboard"
import { getLastMatch } from "./list-matches"

type GetHomeParams = LeagueInput & { db: Db }

const HOME_ROWS = 5

export const getHome = async ({ db, mode }: GetHomeParams) => {
	const [ranking, lastMatch] = await Promise.all([
		loadRanking({ db }),
		getLastMatch({ db }),
	])
	const { rows, matches } = ranking.leagues[mode]
	return {
		leaderboard: rows.slice(0, HOME_ROWS),
		playerCount: rows.length,
		matchCount: matches.length,
		lastMatch,
	}
}
