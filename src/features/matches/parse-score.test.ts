import { describe, expect, it } from "vitest"
import { parseScore } from "./parse-score"

describe("parseScore", () => {
	it("reads a whole number from 0 to 10", () => {
		expect(parseScore("7")).toBe(7)
		expect(parseScore("10")).toBe(10)
		expect(parseScore("0")).toBe(0)
	})

	it("refuses anything else", () => {
		for (const text of ["11", "", "a", "-1", "1.5", " 7"]) {
			expect(parseScore(text)).toBeNull()
		}
	})
})
