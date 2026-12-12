import type { Seat } from "@/lib/api-types"
import type { Mode } from "@/lib/modes"

export type { Mode }
export type Slots = (Seat | null)[]

const SIDES = {
	"1v1": { blue: 1, orange: 1 },
	"2v2": { blue: 2, orange: 2 },
	"2v1": { blue: 2, orange: 1 },
} satisfies Record<Mode, { blue: number; orange: number }>

export const sidesOf = (mode: Mode) => SIDES[mode]

export const seatCount = (mode: Mode) => SIDES[mode].blue + SIDES[mode].orange

type ResizeSlotsParams = { slots: Slots; size: number }

export const resizeSlots = ({ slots, size }: ResizeSlotsParams) =>
	Array.from({ length: size }, (_, index) => slots[index] ?? null)

type SlotsForModeParams = { mode: Mode; blue: Slots; orange: Slots }

const chosenCount = (slots: Slots) =>
	slots.filter((seat) => seat !== null).length

const chosenFirst = (slots: Slots) => [
	...slots.filter((seat) => seat !== null),
	...slots.filter((seat) => seat === null),
]

// A lineup that already fits the mode stays as it is, so a 2 na 1 keeps its pair on either side.
// Otherwise the pair of a 2 na 1 goes to the side that already has more players, blue on a tie.
export const slotsForMode = ({ mode, blue, orange }: SlotsForModeParams) => {
	const sides = sidesOf(mode)
	const fits = (one: number, other: number) =>
		blue.length === one && orange.length === other
	if (fits(sides.blue, sides.orange) || fits(sides.orange, sides.blue)) {
		return { blue, orange }
	}
	const pairOnOrange = mode === "2v1" && chosenCount(orange) > chosenCount(blue)
	return {
		blue: resizeSlots({
			slots: chosenFirst(blue),
			size: pairOnOrange ? sides.orange : sides.blue,
		}),
		orange: resizeSlots({
			slots: chosenFirst(orange),
			size: pairOnOrange ? sides.blue : sides.orange,
		}),
	}
}

type Lineup = { blue: Slots; orange: Slots }
type GrownSideParams = { before: Lineup; after: Lineup }

export const grownSide = ({ before, after }: GrownSideParams) => {
	if (after.blue.length > before.blue.length) return "blue" as const
	if (after.orange.length > before.orange.length) return "orange" as const
	return null
}

export const emptySlots = (size: number) => resizeSlots({ slots: [], size })

// Only a pair has positions: its first slot is Obrana, the second Útok.
export const hasPositions = (slots: Slots) => slots.length === 2

export const swapPositions = (slots: Slots) => slots.toReversed()

export const chosenIds = (...sides: Slots[]) =>
	sides.flat().flatMap((seat) => (seat ? [seat.id] : []))

export const idsOf = (slots: Slots) =>
	slots.flatMap((seat) => (seat ? [seat.id] : []))

type ShuffleSeatsParams = {
	blue: Slots
	orange: Slots
	random?: () => number
}

export const shuffleSeats = ({
	blue,
	orange,
	random = Math.random,
}: ShuffleSeatsParams) => {
	const all = [...blue, ...orange]
	const seats = all.filter((seat) => seat !== null)
	for (let index = seats.length - 1; index > 0; index--) {
		const other = Math.floor(random() * (index + 1))
		;[seats[index], seats[other]] = [seats[other], seats[index]]
	}
	const queue = [...seats]
	const placed = all.map((seat) => (seat === null ? null : queue.shift()))
	return {
		blue: placed.slice(0, blue.length) as Slots,
		orange: placed.slice(blue.length) as Slots,
	}
}
