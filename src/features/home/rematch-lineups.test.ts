import { describe, expect, it } from "vitest"
import { rematchLineups } from "./rematch-lineups"

const seat = (id: string, role: "defense" | "attack" | null = null) => ({
	id,
	role,
})

describe("rematchLineups", () => {
	it("keeps the sides for Odveta and swaps them for the other button", () => {
		expect(
			rematchLineups({ mode: "1v1", blue: [seat("a")], orange: [seat("b")] }),
		).toEqual({
			same: { mode: "1v1", blue: ["a"], orange: ["b"] },
			swapped: { mode: "1v1", blue: ["b"], orange: ["a"] },
		})
	})

	it("seats every pair in its starting positions, Obrana first, on either side", () => {
		const lineups = rematchLineups({
			mode: "2v2",
			blue: [seat("b", "attack"), seat("a", "defense")],
			orange: [seat("c", "defense"), seat("d", "attack")],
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
		})

		expect(lineups.swapped).toEqual({
			mode: "2v1",
			blue: ["d", "u"],
			orange: ["solo"],
		})
	})
})
