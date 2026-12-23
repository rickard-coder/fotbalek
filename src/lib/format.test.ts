import { describe, expect, it } from "vitest"
import { dayLabel, formatClock, formatMoment, NO_DATE } from "./format"

const lateNight = Date.UTC(2026, 11, 3, 23, 30)

describe("dayLabel", () => {
	it("groups a match at 00:30 Prague time under that Prague day", () => {
		expect(dayLabel({ ts: lateNight, now: Date.UTC(2026, 11, 4, 8) })).toBe(
			"Today",
		)
	})

	it("calls the previous Prague day Yesterday", () => {
		expect(dayLabel({ ts: lateNight, now: Date.UTC(2026, 11, 5, 8) })).toBe(
			"Yesterday",
		)
	})

	it("names older days by weekday and date in Prague time", () => {
		expect(
			dayLabel({
				ts: Date.UTC(2026, 11, 1, 12),
				now: Date.UTC(2026, 11, 4, 8),
			}),
		).toBe("Tue 1 Dec")
	})

	it("gives the year of a day in another year, in Prague time", () => {
		const newYear = Date.UTC(2026, 11, 31, 23, 30)
		const now = Date.UTC(2027, 0, 5, 12)

		expect(dayLabel({ ts: newYear, now })).toBe("Fri 1 Jan")
		expect(dayLabel({ ts: newYear - 3_600_000, now })).toBe("31 Dec 2026")
	})

	it("uses the Prague day for now as well", () => {
		expect(
			dayLabel({
				ts: Date.UTC(2026, 11, 4, 8),
				now: Date.UTC(2026, 11, 4, 23, 30),
			}),
		).toBe("Yesterday")
	})
})

describe("a moment no calendar has", () => {
	const NOW = Date.UTC(2026, 11, 4, 8)

	it("shows a dash instead of throwing", () => {
		for (const ts of [9e15, -9e15, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(dayLabel({ ts, now: NOW })).toBe(NO_DATE)
			expect(formatMoment(new Intl.DateTimeFormat("en-GB"), ts)).toBe(NO_DATE)
		}
	})

	it("still formats the last moment a date can hold", () => {
		expect(formatMoment(new Intl.DateTimeFormat("en-CA"), 8.64e15)).toBe(
			"275760-09-13",
		)
	})
})

describe("formatClock", () => {
	it("formats milliseconds as m:ss", () => {
		expect(formatClock(366000)).toBe("6:06")
	})

	it("pads seconds and keeps minutes unbounded", () => {
		expect(formatClock(0)).toBe("0:00")
		expect(formatClock(3725000)).toBe("62:05")
	})
})
