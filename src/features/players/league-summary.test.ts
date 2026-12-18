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
			"1. místo z 6 hráčů · 14 V · 6 P · góly 182:131",
		)
	})

	it("counts a league of one player in the singular", () => {
		expect(leagueSummary({ rank: 1, ...record, leagueSize: 1 })).toBe(
			"1. místo z 1 hráče · 14 V · 6 P · góly 182:131",
		)
	})

	it("leaves out the place of a player who is not in the table", () => {
		expect(leagueSummary({ rank: null, ...record })).toBe(
			"14 V · 6 P · góly 182:131",
		)
	})
})
