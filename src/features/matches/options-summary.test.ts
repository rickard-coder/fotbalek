import { describe, expect, it } from "vitest"
import { mustOpenOptions, optionsSummary } from "./options-summary"

// 13:20 and 16:00 in Prague on 18 December 2026 (CET, UTC+1).
const PLAYED_AT = Date.UTC(2026, 11, 18, 12, 20)
const NOW = Date.UTC(2026, 11, 18, 15, 0)

describe("optionsSummary", () => {
	it("names the day, Prague time, length and swaps", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW,
				minutes: 14,
				swaps: 1,
				tournament: null,
			}),
		).toBe("Today 13:20 · 14 min · 1 swap")
	})

	it("says when the length and the swaps are missing", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW,
				minutes: null,
				swaps: 0,
				tournament: null,
			}),
		).toBe("Today 13:20 · no length · no swaps")
	})

	it("counts several swaps", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW,
				minutes: null,
				swaps: 3,
				tournament: null,
			}),
		).toBe("Today 13:20 · no length · 3 swaps")
	})

	it("leaves swaps out when no side is a pair", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW,
				minutes: null,
				swaps: null,
				tournament: null,
			}),
		).toBe("Today 13:20 · no length")
	})

	it("ends with the tournament", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW,
				minutes: 14,
				swaps: 0,
				tournament: "Vánoční turnaj",
			}),
		).toBe("Today 13:20 · 14 min · no swaps · Vánoční turnaj")
	})

	it("names an earlier day", () => {
		expect(
			optionsSummary({
				playedAt: PLAYED_AT,
				now: NOW + 86_400_000,
				minutes: null,
				swaps: null,
				tournament: null,
			}),
		).toBe("Yesterday 13:20 · no length")
	})

	it("flags a date that cannot be read", () => {
		expect(
			optionsSummary({
				playedAt: Number.NaN,
				now: NOW,
				minutes: null,
				swaps: null,
				tournament: null,
			}),
		).toMatch(/^Invalid date · /)
	})
})

describe("mustOpenOptions", () => {
	it("stays closed while every hidden field is fine", () => {
		expect(
			mustOpenOptions({ validDate: true, validMinutes: true, swapsOk: true }),
		).toBe(false)
	})

	it("opens for a date that cannot be read", () => {
		expect(
			mustOpenOptions({ validDate: false, validMinutes: true, swapsOk: true }),
		).toBe(true)
	})

	it("opens for swaps that do not fit", () => {
		expect(
			mustOpenOptions({ validDate: true, validMinutes: true, swapsOk: false }),
		).toBe(true)
	})

	it("opens when both are wrong", () => {
		expect(
			mustOpenOptions({ validDate: false, validMinutes: true, swapsOk: false }),
		).toBe(true)
	})
})
