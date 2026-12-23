import { MAX_SCORE } from "../../../worker/domain/game-rules"

// A typed final score: a whole number from 0 to 99, or null for anything else.
export const parseScore = (text: string): number | null => {
	if (!/^[0-9]{1,2}$/.test(text)) return null
	const score = Number(text)
	return score <= MAX_SCORE ? score : null
}
