import type { Db } from "../db/get-db"
import { type LeagueInput, loadRanking } from "./list-leaderboard"
import { getLastMatch } from "./list-matches"

type GetHomeParams = LeagueInput & { db: Db }

const HOME_ROWS = 5

export const getHome = async ({ db, mode }: GetHomeParams) => {
	// One ranking for the table and the last match's ELO change.
	const loading = loadRanking({ db })
	const [ranking, lastMatch] = await Promise.all([
		loading,
		getLastMatch({ db, ranking: loading }),
	])
	const { rows, matches } = ranking.leagues[mode]
	return {
		leaderboard: rows.slice(0, HOME_ROWS),
		playerCount: rows.length,
		matchCount: matches.length,
		lastMatch,
	}
}
