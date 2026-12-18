import { describe, expect, it } from "vitest"
import { playedLabel } from "./played-label"

// Friday 18 December 2026, 14:44 in Prague.
const NOW = Date.UTC(2026, 11, 18, 13, 44)
const MINUTE = 60_000

describe("playedLabel", () => {
	it("counts minutes within the last hour", () => {
		expect(playedLabel({ at: NOW - 12 * MINUTE, now: NOW })).toBe("před 12 min")
		expect(playedLabel({ at: NOW - 20_000, now: NOW })).toBe("právě teď")
	})

	it("gives today's and yesterday's matches their Prague time", () => {
		expect(playedLabel({ at: Date.UTC(2026, 11, 18, 10, 32), now: NOW })).toBe(
			"dnes 11:32",
		)
		expect(playedLabel({ at: Date.UTC(2026, 11, 17, 15, 40), now: NOW })).toBe(
			"včera 16:40",
		)
	})

	it("names the day of anything older", () => {
		expect(playedLabel({ at: Date.UTC(2026, 11, 16, 9, 0), now: NOW })).toBe(
			"středa 16. 12.",
		)
	})
})
