import { describe, expect, it } from "vitest"
import {
	roundName,
	roundsOf,
	shortSlotName,
	slotName,
	slotNames,
} from "./bracket-rounds"

describe("roundsOf", () => {
	it("groups slots by round, rounds and slots in ascending order", () => {
		const rounds = roundsOf({
			bracket: [
				{ round: 2, slot: 0 },
				{ round: 1, slot: 1 },
				{ round: 1, slot: 0 },
			],
		})
		expect(rounds).toEqual([
			{
				round: 1,
				slots: [
					{ round: 1, slot: 0 },
					{ round: 1, slot: 1 },
				],
			},
			{ round: 2, slots: [{ round: 2, slot: 0 }] },
		])
	})
})

describe("round names", () => {
	it("counts back from the final", () => {
		expect(roundName({ round: 3, rounds: 3 })).toBe("Final")
		expect(roundName({ round: 2, rounds: 3 })).toBe("Semifinal")
		expect(roundName({ round: 1, rounds: 3 })).toBe("Quarterfinal")
		expect(roundName({ round: 1, rounds: 4 })).toBe("Round of 16")
		expect(roundName({ round: 1, rounds: 5 })).toBe("Round of 32")
	})

	it("numbers a slot only when its round has several", () => {
		expect(slotName({ round: 1, rounds: 2, slot: 1, slotCount: 2 })).toBe(
			"Semifinal 2",
		)
		expect(slotName({ round: 2, rounds: 2, slot: 0, slotCount: 1 })).toBe(
			"Final",
		)
		expect(slotName({ round: 1, rounds: 4, slot: 2, slotCount: 8 })).toBe(
			"Round of 16 · 3",
		)
	})

	it("abbreviates a slot for the next round's placeholder", () => {
		expect(shortSlotName({ round: 1, rounds: 2, slot: 0, slotCount: 2 })).toBe(
			"SF 1",
		)
		expect(shortSlotName({ round: 1, rounds: 4, slot: 2, slotCount: 8 })).toBe(
			"R16 3",
		)
	})
})

describe("slotNames", () => {
	it("names a match by its place in the bracket", () => {
		const nameOf = slotNames({
			bracket: [
				{ round: 1, slot: 0 },
				{ round: 1, slot: 1 },
				{ round: 2, slot: 0 },
			],
		})
		expect(nameOf({ round: 1, slot: 1 })).toBe("Semifinal 2")
		expect(nameOf({ round: 2, slot: 0 })).toBe("Final")
	})

	it("has no name for a group match", () => {
		const nameOf = slotNames({ bracket: [{ round: 1, slot: 0 }] })
		expect(nameOf({ round: null, slot: null })).toBeNull()
	})
})
