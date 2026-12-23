import type { Role, RoleSwap } from "../../../worker/domain/positions"
import type { Mode } from "../../lib/modes"
import { endLineup } from "../matches/end-lineup"

type Seated = { id: string; role: Role | null }
type RematchLineupsParams = {
	mode: Mode
	blue: Seated[]
	orange: Seated[]
	roleSwaps: RoleSwap[]
}

// Both rematches of a match: the same sides, and the sides swapped. Every pair
// starts where it finished, like Rematch on the finished screen and in Matches,
// so nobody has to change places.
export const rematchLineups = ({
	mode,
	blue,
	orange,
	roleSwaps,
}: RematchLineupsParams) => {
	const start = endLineup({ blue, orange, roleSwaps })
	return {
		same: { mode, blue: start.blue, orange: start.orange },
		swapped: { mode, blue: start.orange, orange: start.blue },
	}
}
