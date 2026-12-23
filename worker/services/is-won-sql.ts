import { sql } from "drizzle-orm"
import { match } from "../db/schema"
import { GOAL, WIN_BY } from "../domain/game-rules"

// isWon on the stored score, for a WHERE clause.
export const isWonSql = () =>
	sql`(max(${match.scoreBlue}, ${match.scoreOrange}) >= ${GOAL} and abs(${match.scoreBlue} - ${match.scoreOrange}) >= ${WIN_BY})`
