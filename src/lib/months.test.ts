import { describe, expect, it } from "vitest"
import { monthGenitive, monthLocative, monthName, monthStart } from "./months"

const HOUR_MS = 3_600_000
const JANUARY = new Date(Date.UTC(2027, 0, 14, 9, 30))
const DECEMBER = new Date(Date.UTC(2026, 11, 18, 21, 45))

describe("monthStart", () => {
	it("is midnight on the 1st in Prague, in winter and summer time", () => {
		expect(monthStart(JANUARY)).toBe(Date.UTC(2027, 0, 1) - HOUR_MS)
		expect(monthStart(DECEMBER)).toBe(Date.UTC(2026, 11, 1) - HOUR_MS)
		expect(monthStart(new Date(Date.UTC(2027, 6, 20)))).toBe(
			Date.UTC(2027, 6, 1) - 2 * HOUR_MS,
		)
	})

	it("starts the new month five minutes after midnight in Prague", () => {
		// 23:05 UTC on 31 December is 00:05 on 1 January in Prague.
		const newYear = new Date(Date.UTC(2026, 11, 31, 23, 5))

		expect(monthStart(newYear)).toBe(Date.UTC(2027, 0, 1) - HOUR_MS)
		expect(monthName(newYear)).toBe("Leden")
	})

	it("keeps the old month until the last minute of the 31st in Prague", () => {
		const lastMinute = new Date(Date.UTC(2026, 11, 31, 22, 59))

		expect(monthStart(lastMinute)).toBe(Date.UTC(2026, 11, 1) - HOUR_MS)
		expect(monthName(lastMinute)).toBe("Prosinec")
	})

	it("crosses into summer time at the end of March", () => {
		// Summer time starts on 28 March 2027; April begins at 22:00 UTC.
		expect(monthStart(new Date(Date.UTC(2027, 2, 31, 22, 0)))).toBe(
			Date.UTC(2027, 2, 31, 22, 0),
		)
		expect(monthStart(new Date(Date.UTC(2027, 2, 31, 21, 59)))).toBe(
			Date.UTC(2027, 2, 1) - HOUR_MS,
		)
	})
})

describe("month names", () => {
	it("names the month for the switch, capitalised", () => {
		expect(monthName(JANUARY)).toBe("Leden")
		expect(monthName(DECEMBER)).toBe("Prosinec")
	})

	it("says from the 1st of which month", () => {
		expect(monthGenitive(JANUARY)).toBe("ledna")
		expect(monthGenitive(DECEMBER)).toBe("prosince")
	})

	it("says in which month", () => {
		expect(monthLocative(JANUARY)).toBe("lednu")
		expect(monthLocative(DECEMBER)).toBe("prosinci")
	})

	it("has a name in every case for all twelve months", () => {
		const months = Array.from(
			{ length: 12 },
			(_, index) => new Date(Date.UTC(2026, index, 15)),
		)

		expect(months.map(monthName)).toEqual([
			"Leden",
			"Únor",
			"Březen",
			"Duben",
			"Květen",
			"Červen",
			"Červenec",
			"Srpen",
			"Září",
			"Říjen",
			"Listopad",
			"Prosinec",
		])
		expect(months.map(monthGenitive)).toEqual([
			"ledna",
			"února",
			"března",
			"dubna",
			"května",
			"června",
			"července",
			"srpna",
			"září",
			"října",
			"listopadu",
			"prosince",
		])
		expect(months.map(monthLocative)).toEqual([
			"lednu",
			"únoru",
			"březnu",
			"dubnu",
			"květnu",
			"červnu",
			"červenci",
			"srpnu",
			"září",
			"říjnu",
			"listopadu",
			"prosinci",
		])
	})
})
