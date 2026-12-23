import { describe, expect, it } from "vitest"
import { monthName, monthStart } from "./months"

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
		expect(monthName(newYear)).toBe("January")
	})

	it("keeps the old month until the last minute of the 31st in Prague", () => {
		const lastMinute = new Date(Date.UTC(2026, 11, 31, 22, 59))

		expect(monthStart(lastMinute)).toBe(Date.UTC(2026, 11, 1) - HOUR_MS)
		expect(monthName(lastMinute)).toBe("December")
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
