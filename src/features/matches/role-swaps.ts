import { GOAL } from "../../../worker/domain/game-rules"
import {
	ROLES,
	type RoleSwap,
	type Side,
} from "../../../worker/domain/positions"
import { checkRoleSwaps } from "../../../worker/domain/role-swaps"
import { hasPositions, type Slots } from "../match-setup/slots"

type Lineup = { blue: Slots; orange: Slots }

const SIDES = ["blue", "orange"] as const satisfies Side[]

const slotsOf = ({ blue, orange }: Lineup, side: Side) =>
	side === "blue" ? blue : orange

const goalsAt = (swap: RoleSwap) => swap.scoreBlue + swap.scoreOrange

// Swaps that can follow each other never go down in score, so sorting by goals
// puts them in the order they happened; any that cannot follow each other are
// left for checkRoleSwaps to refuse.
export const inPlayOrder = (swaps: RoleSwap[]) =>
	swaps.toSorted((left, right) => goalsAt(left) - goalsAt(right))

export const sameSwaps = (left: RoleSwap[], right: RoleSwap[]) =>
	left.length === right.length &&
	left.every(
		(swap, index) =>
			swap.side === right[index].side &&
			swap.scoreBlue === right[index].scoreBlue &&
			swap.scoreOrange === right[index].scoreOrange,
	)

// "Prohodit týmy" trades the sides and their scores; each swap goes with its pair.
export const mirrorSwaps = (swaps: RoleSwap[]) =>
	swaps.map(
		(swap): RoleSwap => ({
			side: swap.side === "blue" ? "orange" : "blue",
			scoreBlue: swap.scoreOrange,
			scoreOrange: swap.scoreBlue,
		}),
	)

export const pairSides = (lineup: Lineup) =>
	SIDES.filter((side) => hasPositions(slotsOf(lineup, side)))

type PairSwapsParams = Lineup & { swaps: RoleSwap[] }

// A side that is no longer a pair loses its swaps.
export const pairSwaps = ({ swaps, ...lineup }: PairSwapsParams) => {
	const sides = pairSides(lineup)
	return swaps.filter((swap) => sides.includes(swap.side))
}

type CheckFormSwapsParams = PairSwapsParams & {
	scoreBlue: number
	scoreOrange: number
}

export const checkFormSwaps = ({
	swaps,
	scoreBlue,
	scoreOrange,
	...lineup
}: CheckFormSwapsParams) =>
	checkRoleSwaps({
		seats: SIDES.flatMap((side) => {
			const slots = slotsOf(lineup, side)
			return slots.map((_, index) => ({
				side,
				role: hasPositions(slots) ? ROLES[index] : null,
			}))
		}),
		scoreBlue,
		scoreOrange,
		swaps: inPlayOrder(swaps),
	})

type NextSwapScoreParams = {
	side: Side
	swaps: RoleSwap[]
	scoreBlue: number
	scoreOrange: number
}

// A new swap starts halfway through the match, but never before the last one.
// Where the same pair already swapped at that score, it starts one goal later,
// given to the side with more goals still to come; a swap stays below 10.
export const nextSwapScore = ({
	side,
	swaps,
	scoreBlue,
	scoreOrange,
}: NextSwapScoreParams) => {
	const last = inPlayOrder(swaps).at(-1)
	const topBlue = Math.min(scoreBlue, GOAL - 1)
	const topOrange = Math.min(scoreOrange, GOAL - 1)
	const start = {
		scoreBlue: Math.min(
			Math.max(last?.scoreBlue ?? 0, Math.floor(scoreBlue / 2)),
			topBlue,
		),
		scoreOrange: Math.min(
			Math.max(last?.scoreOrange ?? 0, Math.floor(scoreOrange / 2)),
			topOrange,
		),
	}
	const taken = swaps.some(
		(swap) =>
			swap.side === side &&
			swap.scoreBlue === start.scoreBlue &&
			swap.scoreOrange === start.scoreOrange,
	)
	const roomBlue = topBlue - start.scoreBlue
	const roomOrange = topOrange - start.scoreOrange
	if (!taken || (roomBlue <= 0 && roomOrange <= 0)) return start
	return roomBlue >= roomOrange
		? { ...start, scoreBlue: start.scoreBlue + 1 }
		: { ...start, scoreOrange: start.scoreOrange + 1 }
}
