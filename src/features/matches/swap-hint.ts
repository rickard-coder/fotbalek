import type { RoleSwap } from "../../../worker/domain/positions"
import { formatScore } from "../../lib/format"

// One swap shows its score, more show how many; full lists every score.
export const swapHint = (swaps: RoleSwap[]) => {
	const scores = swaps.map((swap) =>
		formatScore(swap.scoreBlue, swap.scoreOrange),
	)
	return {
		short: scores.length === 1 ? scores[0] : `${scores.length}×`,
		full: `Prohodili pozice při stavu ${scores.join(", ")}`,
	}
}
