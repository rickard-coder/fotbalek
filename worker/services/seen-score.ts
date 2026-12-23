import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { match } from "../db/schema"
import { Refusal } from "../refusal"

type Score = { scoreBlue: number; scoreOrange: number }
export type SeenScore = Score | undefined
type CheckSeenParams = { row: Score; seen: SeenScore }

export const SCORE_CHANGED = "The score has changed in the meantime. Check it."

const goals = z.int().min(0)

// The score on the screen of whoever taps. With it, a goal or an undo meant for
// another score is refused; the table and agents leave it out.
export const seenScoreInput = z
	.object({ scoreBlue: goals, scoreOrange: goals })
	.optional()

// For a WHERE clause: undefined, so no condition, when no score was sent.
export const isSeenSql = (seen: SeenScore) =>
	seen &&
	and(
		eq(match.scoreBlue, seen.scoreBlue),
		eq(match.scoreOrange, seen.scoreOrange),
	)

export const checkSeen = ({ row, seen }: CheckSeenParams) => {
	if (
		seen &&
		(row.scoreBlue !== seen.scoreBlue || row.scoreOrange !== seen.scoreOrange)
	) {
		throw new Refusal(409, SCORE_CHANGED)
	}
}
