import { describe, expect, it } from "vitest"
import {
	emptyMonthLine,
	idleLine,
	monthCaption,
	signedGain,
	totalCaption,
} from "./captions"

const DECEMBER = new Date(2026, 11, 18)

describe("totalCaption", () => {
	it.each([
		{
			matchCount: 137,
			caption: "Podle ELO · jen ze zápasů 1 na 1 · 137 zápasů",
		},
		{ matchCount: 1, caption: "Podle ELO · jen ze zápasů 1 na 1 · 1 zápas" },
		{ matchCount: 3, caption: "Podle ELO · jen ze zápasů 1 na 1 · 3 zápasy" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(totalCaption({ mode: "1v1", matchCount })).toBe(caption)
	})
})

describe("monthCaption", () => {
	it.each([
		{ matchCount: 34, caption: "Zisk ELO od 1. prosince · 34 zápasů 1 na 1" },
		{ matchCount: 1, caption: "Zisk ELO od 1. prosince · 1 zápas 1 na 1" },
		{ matchCount: 2, caption: "Zisk ELO od 1. prosince · 2 zápasy 1 na 1" },
	])("says $caption", ({ matchCount, caption }) => {
		expect(monthCaption({ mode: "1v1", matchCount, month: DECEMBER })).toBe(
			caption,
		)
	})

	it("leaves out the count before the month's first match", () => {
		expect(monthCaption({ mode: "2v1", matchCount: 0, month: DECEMBER })).toBe(
			"Zisk ELO od 1. prosince · 2 na 1",
		)
	})

	it("names the month it starts in", () => {
		expect(
			monthCaption({ mode: "2v2", matchCount: 5, month: new Date(2027, 0, 3) }),
		).toBe("Zisk ELO od 1. ledna · 5 zápasů 2 na 2")
	})
})

describe("month lines", () => {
	it("says who has not played this month", () => {
		expect(idleLine({ month: DECEMBER, names: ["martin", "domča"] })).toBe(
			"Bez zápasu v prosinci: martin, domča",
		)
	})

	it("says nobody has played yet", () => {
		expect(emptyMonthLine(DECEMBER)).toBe("V prosinci se zatím nehrálo.")
		expect(emptyMonthLine(new Date(2027, 8, 1))).toBe(
			"V září se zatím nehrálo.",
		)
	})
})

describe("signedGain", () => {
	it("signs a gain, a loss with a real minus, and nothing as ±0", () => {
		expect(signedGain(41)).toBe("+41")
		expect(signedGain(-66)).toBe("−66")
		expect(signedGain(0)).toBe("±0")
	})
})
