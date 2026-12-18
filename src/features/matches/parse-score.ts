import { GOAL } from "../../../worker/domain/game-rules"

// A typed final score: a whole number from 0 to 10, or null for anything else.
export const parseScore = (text: string): number | null => {
	if (!/^[0-9]{1,2}$/.test(text)) return null
	const score = Number(text)
	return score <= GOAL ? score : null
}
