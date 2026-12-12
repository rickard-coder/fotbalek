import { describe, expect, it } from "vitest"
import { endLineup } from "./end-lineup"

const doubles = {
	blue: [
		{ id: "a", role: "defense" as const },
		{ id: "b", role: "attack" as const },
	],
	orange: [
		{ id: "c", role: "defense" as const },
		{ id: "d", role: "attack" as const },
	],
}

describe("endLineup", () => {
	it("keeps the starting positions without swaps", () => {
		expect(endLineup({ ...doubles, roleSwaps: [] })).toEqual({
			blue: ["a", "b"],
			orange: ["c", "d"],
		})
	})

	it("puts the pair that swapped once in its new positions", () => {
		expect(
			endLineup({
				...doubles,
				roleSwaps: [{ side: "orange", scoreBlue: 5, scoreOrange: 3 }],
			}),
		).toEqual({ blue: ["a", "b"], orange: ["d", "c"] })
	})

	it("brings a pair that swapped twice back to where it started", () => {
		expect(
			endLineup({
				...doubles,
				roleSwaps: [
					{ side: "blue", scoreBlue: 2, scoreOrange: 1 },
					{ side: "blue", scoreBlue: 6, scoreOrange: 4 },
				],
			}),
		).toEqual({ blue: ["a", "b"], orange: ["c", "d"] })
	})

	it("keeps the order of players without positions", () => {
		expect(
			endLineup({
				blue: [
					{ id: "a", role: null },
					{ id: "b", role: null },
				],
				orange: [{ id: "c", role: null }],
				roleSwaps: [],
			}),
		).toEqual({ blue: ["a", "b"], orange: ["c"] })
	})
})
