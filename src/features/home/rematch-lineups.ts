import type { Role } from "../../../worker/domain/positions"
import type { Mode } from "../../lib/modes"
import { endLineup } from "../matches/end-lineup"

type Seated = { id: string; role: Role | null }
type RematchLineupsParams = { mode: Mode; blue: Seated[]; orange: Seated[] }

// Both rematches of a match: the same sides, and the sides swapped. Every pair
// starts where it started the match (Obrana first, as the server seats ids in
// order), so no swaps are applied.
export const rematchLineups = ({
	mode,
	blue,
	orange,
}: RematchLineupsParams) => {
	const start = endLineup({ blue, orange, roleSwaps: [] })
	return {
		same: { mode, blue: start.blue, orange: start.orange },
		swapped: { mode, blue: start.orange, orange: start.blue },
	}
}
