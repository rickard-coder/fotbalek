import { describe, expect, it } from "vitest"
import { leagueSummary } from "./league-summary"

const record = {
	leagueSize: 6,
	won: 14,
	lost: 6,
	goalsFor: 182,
	goalsAgainst: 131,
}

describe("leagueSummary", () => {
	it("names the place in the league, the record and the goals", () => {
		expect(leagueSummary({ rank: 1, ...record })).toBe(
			"#1 of 6 · 14 W · 6 L · goals 182:131",
		)
	})

	it("leaves out the place of a player who is not in the table", () => {
		expect(leagueSummary({ rank: null, ...record })).toBe(
			"14 W · 6 L · goals 182:131",
		)
	})
})
