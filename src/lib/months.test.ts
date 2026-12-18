import { describe, expect, it } from "vitest"
import { monthGenitive, monthLocative, monthName, monthStart } from "./months"

const JANUARY = new Date(2027, 0, 14, 9, 30)
const DECEMBER = new Date(2026, 11, 18, 21, 45)

describe("monthStart", () => {
	it("is midnight on the 1st, on the device's clock", () => {
		expect(monthStart(JANUARY)).toBe(new Date(2027, 0, 1).getTime())
		expect(monthStart(DECEMBER)).toBe(new Date(2026, 11, 1).getTime())
	})

	it("starts the new month five minutes after midnight on the 1st", () => {
		expect(monthStart(new Date(2027, 0, 1, 0, 5))).toBe(
			new Date(2027, 0, 1).getTime(),
		)
	})

	it("keeps the old month until the last minute of the 31st", () => {
		expect(monthStart(new Date(2026, 11, 31, 23, 59))).toBe(
			new Date(2026, 11, 1).getTime(),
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
			(_, index) => new Date(2026, index, 1),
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
