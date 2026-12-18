import { describe, expect, it } from "vitest"
import { NO_DATE } from "../../lib/format"
import { clockTime, formatMatchMeta } from "./format-match-meta"

const PLAYED_AT = Date.UTC(2026, 11, 4, 8, 41)

describe("formatMatchMeta", () => {
	it("shows Prague time, mode and length", () => {
		expect(
			formatMatchMeta({
				mode: "2v2",
				playedAt: PLAYED_AT,
				durationMs: 360_000,
			}),
		).toBe("9:41 · 2 na 2 · 6 min")
	})

	it("leaves the length out when the match has none", () => {
		expect(
			formatMatchMeta({ mode: "1v1", playedAt: PLAYED_AT, durationMs: null }),
		).toBe("9:41 · 1 na 1")
	})

	it("names a 2 na 1 match", () => {
		expect(
			formatMatchMeta({ mode: "2v1", playedAt: PLAYED_AT, durationMs: null }),
		).toBe("9:41 · 2 na 1")
	})

	it("shows a dash for a time no calendar has", () => {
		expect(clockTime(9e15)).toBe(NO_DATE)
	})
})
