import { describe, expect, it } from "vitest"
import { liveClock } from "./live-clock"

const SECOND_MS = 1000

describe("liveClock", () => {
	it("shows minutes and seconds under an hour", () => {
		expect(liveClock(125 * SECOND_MS)).toBe("2:05")
		expect(liveClock(0)).toBe("0:00")
		expect(liveClock(3599 * SECOND_MS + 999)).toBe("59:59")
	})

	it("adds hours from an hour on", () => {
		expect(liveClock(3725 * SECOND_MS)).toBe("1:02:05")
		expect(liveClock(3600 * SECOND_MS)).toBe("1:00:00")
		expect(liveClock(501_228 * SECOND_MS)).toBe("139:13:48")
	})
})
