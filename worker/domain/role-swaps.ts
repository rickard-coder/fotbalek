import { GOAL, refuse } from "./game-rules"
import type { Role, RoleSwap, Side } from "./positions"

type Seat = { side: Side; role: Role | null }

type CheckRoleSwapsParams = {
	seats: Seat[]
	scoreBlue: number
	scoreOrange: number
	swaps: RoleSwap[]
}

export const NO_ROLES = "Tenhle tým nemá pozice."
const NOT_THERE = "Prohození pozic musí být při stavu, který v zápase nastal."

// More than a match can hold: each side swaps at most once per score it passes.
export const MAX_ROLE_SWAPS = 4 * GOAL

const swapKey = ({ side, scoreBlue, scoreOrange }: RoleSwap) =>
	`${side}:${scoreBlue}:${scoreOrange}`

export const checkRoleSwaps = ({
	seats,
	scoreBlue,
	scoreOrange,
	swaps,
}: CheckRoleSwapsParams) => {
	const hasRoles = (side: Side) =>
		seats.some((seat) => seat.side === side && seat.role !== null)
	const seen = new Set<string>()
	let previous = { scoreBlue: 0, scoreOrange: 0 }
	for (const swap of swaps) {
		if (!hasRoles(swap.side)) return refuse(NO_ROLES)
		// A swap happens during play: never past the final score, never once a
		// side has its 10, and the same side swapping twice at one score is no swap.
		if (
			swap.scoreBlue < 0 ||
			swap.scoreOrange < 0 ||
			swap.scoreBlue > scoreBlue ||
			swap.scoreOrange > scoreOrange ||
			swap.scoreBlue >= GOAL ||
			swap.scoreOrange >= GOAL ||
			seen.has(swapKey(swap))
		) {
			return refuse(NOT_THERE)
		}
		if (
			swap.scoreBlue < previous.scoreBlue ||
			swap.scoreOrange < previous.scoreOrange
		) {
			return refuse("Prohození pozic musí jít po sobě podle skóre.")
		}
		seen.add(swapKey(swap))
		previous = swap
	}
	return { ok: true } as const
}
