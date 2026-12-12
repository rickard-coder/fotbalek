import { refuse } from "./game-rules"
import type { Role, RoleSwap, Side } from "./positions"

type Seat = { side: Side; role: Role | null }

type CheckRoleSwapsParams = {
	seats: Seat[]
	scoreBlue: number
	scoreOrange: number
	swaps: RoleSwap[]
}

export const NO_ROLES = "Tenhle tým nemá pozice."

export const checkRoleSwaps = ({
	seats,
	scoreBlue,
	scoreOrange,
	swaps,
}: CheckRoleSwapsParams) => {
	const hasRoles = (side: Side) =>
		seats.some((seat) => seat.side === side && seat.role !== null)
	let previous = { scoreBlue: 0, scoreOrange: 0 }
	for (const swap of swaps) {
		if (!hasRoles(swap.side)) return refuse(NO_ROLES)
		if (
			swap.scoreBlue < 0 ||
			swap.scoreOrange < 0 ||
			swap.scoreBlue > scoreBlue ||
			swap.scoreOrange > scoreOrange
		) {
			return refuse(
				"Prohození pozic musí být při stavu, který v zápase nastal.",
			)
		}
		if (
			swap.scoreBlue < previous.scoreBlue ||
			swap.scoreOrange < previous.scoreOrange
		) {
			return refuse("Prohození pozic musí jít po sobě podle skóre.")
		}
		previous = swap
	}
	return { ok: true } as const
}
