import { describe, expect, it } from "vitest"
import { winStreakLabel } from "./win-streak"

describe("winStreakLabel", () => {
	it("names a win streak of two or more", () => {
		expect(winStreakLabel({ result: "W", count: 2 })).toBe("2 wins in a row")
		expect(winStreakLabel({ result: "W", count: 7 })).toBe("7 wins in a row")
	})

	it("hides a single win, a losing streak and no streak", () => {
		expect(winStreakLabel({ result: "W", count: 1 })).toBeNull()
		expect(winStreakLabel({ result: "L", count: 4 })).toBeNull()
		expect(winStreakLabel(null)).toBeNull()
	})
})
