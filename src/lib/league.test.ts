import { describe, expect, it } from "vitest"
import { leagueCaption, parseLeague } from "./league"

describe("parseLeague", () => {
	it("keeps a stored match mode", () => {
		expect(parseLeague("2v2")).toBe("2v2")
		expect(parseLeague("2v1")).toBe("2v1")
	})

	it("falls back to 1v1 for anything else", () => {
		expect(parseLeague("xyz")).toBe("1v1")
		expect(parseLeague("")).toBe("1v1")
		expect(parseLeague(null)).toBe("1v1")
	})
})

describe("leagueCaption", () => {
	it.each([
		{ matchCount: 41, caption: "41 2v2 matches" },
		{ matchCount: 1, caption: "1 2v2 match" },
		{ matchCount: 3, caption: "3 2v2 matches" },
		{ matchCount: 0, caption: "0 2v2 matches" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(leagueCaption({ mode: "2v2", matchCount })).toBe(caption)
	})

	it("names the league", () => {
		expect(leagueCaption({ mode: "2v1", matchCount: 5 })).toBe("5 2v1 matches")
	})
})
