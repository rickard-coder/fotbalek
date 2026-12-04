import { describe, expect, it } from "vitest"
import { winStreakLabel } from "./win-streak"

describe("winStreakLabel", () => {
	it("names a win streak of two or more in the genitive plural", () => {
		expect(winStreakLabel({ result: "V", count: 2 })).toBe("série 2 výher")
		expect(winStreakLabel({ result: "V", count: 7 })).toBe("série 7 výher")
	})

	it("hides a single win, a losing streak and no streak", () => {
		expect(winStreakLabel({ result: "V", count: 1 })).toBeNull()
		expect(winStreakLabel({ result: "P", count: 4 })).toBeNull()
		expect(winStreakLabel(null)).toBeNull()
	})
})
