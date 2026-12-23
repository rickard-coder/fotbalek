import { describe, expect, it } from "vitest"
import {
	emptyMonthLine,
	idleLine,
	monthCaption,
	totalCaption,
} from "./captions"

const DECEMBER = new Date(2026, 11, 18)

describe("totalCaption", () => {
	it.each([
		{
			matchCount: 137,
			caption: "137 1v1 matches",
		},
		{ matchCount: 1, caption: "1 1v1 match" },
		{ matchCount: 3, caption: "3 1v1 matches" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(totalCaption({ mode: "1v1", matchCount })).toBe(caption)
	})
})

describe("monthCaption", () => {
	it.each([
		{ matchCount: 34, caption: "ELO gained since 1 December · 34 1v1 matches" },
		{ matchCount: 1, caption: "ELO gained since 1 December · 1 1v1 match" },
		{ matchCount: 2, caption: "ELO gained since 1 December · 2 1v1 matches" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(monthCaption({ mode: "1v1", matchCount, month: DECEMBER })).toBe(
			caption,
		)
	})

	it("leaves out the count before the month's first match", () => {
		expect(monthCaption({ mode: "2v1", matchCount: 0, month: DECEMBER })).toBe(
			"ELO gained since 1 December",
		)
	})

	it("names the month it starts in", () => {
		expect(
			monthCaption({ mode: "2v2", matchCount: 5, month: new Date(2027, 0, 3) }),
		).toBe("ELO gained since 1 January · 5 2v2 matches")
	})
})

describe("month lines", () => {
	it("says who has not played this month", () => {
		expect(idleLine({ month: DECEMBER, names: ["martin", "domča"] })).toBe(
			"No match in December: martin, domča",
		)
	})

	it("says nobody has played yet", () => {
		expect(emptyMonthLine(DECEMBER)).toBe("No matches in December yet.")
		expect(emptyMonthLine(new Date(2027, 8, 1))).toBe(
			"No matches in September yet.",
		)
	})
})
