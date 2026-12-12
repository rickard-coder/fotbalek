import type { FinishedMatch } from "./elo"

export const ROLES = ["defense", "attack"] as const

export type Role = (typeof ROLES)[number]
export type Side = "blue" | "orange"

// That side's two players swapped positions when the score was scoreBlue:scoreOrange.
export type RoleSwap = { side: Side; scoreBlue: number; scoreOrange: number }

export type PositionedMatch = FinishedMatch & {
	// The starting position of each player; players without one are absent.
	roles: Record<string, Role>
	// Swap points in the order they happened.
	swaps: RoleSwap[]
}

export const otherRole = (role: Role): Role =>
	role === "defense" ? "attack" : "defense"

type SwapCountParams = { swaps: RoleSwap[]; side: Side }

export const swapCount = ({ swaps, side }: SwapCountParams) =>
	swaps.filter((swap) => swap.side === side).length

type CurrentRoleParams = { role: Role; side: Side; swaps: RoleSwap[] }

// The position a player holds now: their starting one, flipped once per swap of their side.
export const currentRole = ({ role, side, swaps }: CurrentRoleParams) =>
	swapCount({ swaps, side }) % 2 === 0 ? role : otherRole(role)
