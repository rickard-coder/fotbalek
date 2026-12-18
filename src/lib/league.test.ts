import { describe, expect, it } from "vitest"
import { leagueCaption, parseLeague } from "./league"

describe("parseLeague", () => {
	it("keeps a stored match mode", () => {
		expect(parseLeague("1v1")).toBe("1v1")
		expect(parseLeague("2v1")).toBe("2v1")
	})

	it("falls back to 2 na 2 for anything else", () => {
		expect(parseLeague("xyz")).toBe("2v2")
		expect(parseLeague("")).toBe("2v2")
		expect(parseLeague(null)).toBe("2v2")
	})
})

describe("leagueCaption", () => {
	it.each([
		{ matchCount: 41, caption: "Jen ze zápasů 2 na 2 · 41 zápasů" },
		{ matchCount: 1, caption: "Jen ze zápasů 2 na 2 · 1 zápas" },
		{ matchCount: 3, caption: "Jen ze zápasů 2 na 2 · 3 zápasy" },
		{ matchCount: 0, caption: "Jen ze zápasů 2 na 2 · 0 zápasů" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(leagueCaption({ mode: "2v2", matchCount })).toBe(caption)
	})

	it("names the league", () => {
		expect(leagueCaption({ mode: "2v1", matchCount: 5 })).toBe(
			"Jen ze zápasů 2 na 1 · 5 zápasů",
		)
	})
})
