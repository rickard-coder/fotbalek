import { describe, expect, it } from "vitest"
import { roundName, roundsOf, shortSlotName, slotName } from "./bracket-rounds"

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
		expect(roundName({ round: 3, rounds: 3 })).toBe("Finále")
		expect(roundName({ round: 2, rounds: 3 })).toBe("Semifinále")
		expect(roundName({ round: 1, rounds: 3 })).toBe("Čtvrtfinále")
		expect(roundName({ round: 1, rounds: 4 })).toBe("1. kolo")
	})

	it("numbers a slot only when its round has several", () => {
		expect(slotName({ round: 1, rounds: 2, slot: 1, slotCount: 2 })).toBe(
			"Semifinále 2",
		)
		expect(slotName({ round: 2, rounds: 2, slot: 0, slotCount: 1 })).toBe(
			"Finále",
		)
	})

	it("abbreviates a slot for the next round's placeholder", () => {
		expect(shortSlotName({ round: 1, rounds: 2, slot: 0, slotCount: 2 })).toBe(
			"SF 1",
		)
		expect(shortSlotName({ round: 1, rounds: 4, slot: 2, slotCount: 8 })).toBe(
			"1. kolo 3",
		)
	})
})
