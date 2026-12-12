import { describe, expect, it } from "vitest"
import { swapHint } from "./swap-hint"

describe("swapHint", () => {
	it("shows the score of a single swap", () => {
		expect(swapHint([{ side: "blue", scoreBlue: 5, scoreOrange: 3 }])).toEqual({
			short: "5:3",
			full: "Prohodili pozice při stavu 5:3",
		})
	})

	it("counts several swaps and lists them in full", () => {
		expect(
			swapHint([
				{ side: "blue", scoreBlue: 2, scoreOrange: 1 },
				{ side: "blue", scoreBlue: 7, scoreOrange: 4 },
			]),
		).toEqual({ short: "2×", full: "Prohodili pozice při stavu 2:1, 7:4" })
	})
})
