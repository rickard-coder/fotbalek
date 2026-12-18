import { describe, expect, it } from "vitest"
import { rematchLineups } from "./rematch-lineups"

const seat = (id: string, role: "defense" | "attack" | null = null) => ({
	id,
	role,
})

describe("rematchLineups", () => {
	it("keeps the sides for Odveta and swaps them for the other button", () => {
		expect(
			rematchLineups({
				mode: "1v1",
				blue: [seat("a")],
				orange: [seat("b")],
				roleSwaps: [],
			}),
		).toEqual({
			same: { mode: "1v1", blue: ["a"], orange: ["b"] },
			swapped: { mode: "1v1", blue: ["b"], orange: ["a"] },
		})
	})

	it("seats every pair Obrana first, on either side", () => {
		const lineups = rematchLineups({
			mode: "2v2",
			blue: [seat("b", "attack"), seat("a", "defense")],
			orange: [seat("c", "defense"), seat("d", "attack")],
			roleSwaps: [],
		})

		expect(lineups).toEqual({
			same: { mode: "2v2", blue: ["a", "b"], orange: ["c", "d"] },
			swapped: { mode: "2v2", blue: ["c", "d"], orange: ["a", "b"] },
		})
	})

	it("moves the pair of a 2 na 1 to the other side in its own positions", () => {
		const lineups = rematchLineups({
			mode: "2v1",
			blue: [seat("solo")],
			orange: [seat("d", "defense"), seat("u", "attack")],
			roleSwaps: [],
		})

		expect(lineups.swapped).toEqual({
			mode: "2v1",
			blue: ["d", "u"],
			orange: ["solo"],
		})
	})

	it("starts each pair where it finished, like the other Odveta buttons", () => {
		const lineups = rematchLineups({
			mode: "2v2",
			blue: [seat("a", "defense"), seat("b", "attack")],
			orange: [seat("c", "defense"), seat("d", "attack")],
			roleSwaps: [{ side: "blue", scoreBlue: 3, scoreOrange: 2 }],
		})

		expect(lineups.same).toEqual({
			mode: "2v2",
			blue: ["b", "a"],
			orange: ["c", "d"],
		})
		expect(lineups.swapped).toEqual({
			mode: "2v2",
			blue: ["c", "d"],
			orange: ["b", "a"],
		})
	})
})
