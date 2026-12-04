import { describe, expect, it } from "vitest"
import { whenLabel } from "./when-label"

const NOW = Date.UTC(2026, 11, 4, 9, 0)
const MINUTE = 60_000

describe("whenLabel", () => {
	it("counts minutes within the last hour", () => {
		expect(whenLabel({ at: NOW - 2 * MINUTE, now: NOW })).toBe("před 2 min")
		expect(whenLabel({ at: NOW - 10_000, now: NOW })).toBe("právě teď")
	})

	it("shows the Prague clock time for anything older", () => {
		expect(whenLabel({ at: Date.UTC(2026, 11, 4, 7, 18), now: NOW })).toBe(
			"8:18",
		)
	})
})
