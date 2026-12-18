import { describe, expect, it } from "vitest"
import { toLocalInput } from "../../lib/local-datetime"
import { playedAtLimits } from "./played-at-limits"

const NOW = new Date(2026, 11, 18, 0, 10, 30).getTime()

describe("playedAtLimits", () => {
	it("lets a member pick from 7 days back up to the current minute", () => {
		expect(playedAtLimits({ now: NOW, admin: false })).toEqual({
			min: "2026-12-11T00:11",
			max: "2026-12-18T00:10",
		})
	})

	it("lets the admin go back to 2020", () => {
		expect(playedAtLimits({ now: NOW, admin: true })).toEqual({
			min: toLocalInput(Date.UTC(2020, 0, 1)),
			max: "2026-12-18T00:10",
		})
	})
})
