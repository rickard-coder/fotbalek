import type { Seat } from "@/lib/api-types"

export type Slots = (Seat | null)[]
export type Mode = "1v1" | "2v2" | "2v1"

export const sizeOf = (mode: Mode) => (mode === "1v1" ? 1 : 2)

type ResizeSlotsParams = { slots: Slots; size: number }

export const resizeSlots = ({ slots, size }: ResizeSlotsParams) =>
	Array.from({ length: size }, (_, index) => slots[index] ?? null)

export const emptySlots = (size: number) => resizeSlots({ slots: [], size })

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
