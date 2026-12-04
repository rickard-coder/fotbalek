import { describe, expect, it } from "vitest"
import { dayLabel, formatClock } from "./format"

const lateNight = Date.UTC(2026, 11, 3, 23, 30)

describe("dayLabel", () => {
	it("groups a match at 00:30 Prague time under that Prague day", () => {
		expect(dayLabel({ ts: lateNight, now: Date.UTC(2026, 11, 4, 8) })).toBe(
			"Dnes",
		)
	})

	it("calls the previous Prague day Včera", () => {
		expect(dayLabel({ ts: lateNight, now: Date.UTC(2026, 11, 5, 8) })).toBe(
			"Včera",
		)
	})

	it("names older days by weekday and date in Prague time", () => {
		expect(
			dayLabel({
				ts: Date.UTC(2026, 11, 1, 12),
				now: Date.UTC(2026, 11, 4, 8),
			}),
		).toBe("úterý 1. 12.")
	})

	it("uses the Prague day for now as well", () => {
		expect(
			dayLabel({
				ts: Date.UTC(2026, 11, 4, 8),
				now: Date.UTC(2026, 11, 4, 23, 30),
			}),
		).toBe("Včera")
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
