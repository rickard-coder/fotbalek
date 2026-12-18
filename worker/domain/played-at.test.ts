import { describe, expect, it } from "vitest"
import { Refusal } from "../refusal"
import { LOCK_MS } from "./permissions"
import {
	checkDuration,
	checkPlayedAt,
	DATE_IN_FUTURE,
	DATE_INVALID,
	DATE_TOO_OLD,
	DURATION_TOO_LONG,
	EARLIEST_PLAYED_AT,
	FUTURE_SLACK_MS,
	MAX_DURATION_MINUTES,
} from "./played-at"

const NOW = Date.UTC(2026, 11, 18, 23, 10)
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const refusalOf = (check: () => void) => {
	try {
		check()
	} catch (error) {
		if (error instanceof Refusal) {
			return { status: error.status, message: error.message }
		}
		throw error
	}
	return null
}

describe("checkPlayedAt", () => {
	it("lets a member log last night's match a few minutes later", () => {
		expect(
			refusalOf(() =>
				checkPlayedAt({ playedAt: NOW - 20 * MINUTE, now: NOW, admin: false }),
			),
		).toBeNull()
	})

	it("keeps a member within the last 7 days", () => {
		expect(
			refusalOf(() =>
				checkPlayedAt({
					playedAt: NOW - LOCK_MS + MINUTE,
					now: NOW,
					admin: false,
				}),
			),
		).toBeNull()
		expect(
			refusalOf(() =>
				checkPlayedAt({ playedAt: NOW - 8 * DAY, now: NOW, admin: false }),
			),
		).toEqual({ status: 400, message: DATE_TOO_OLD })
	})

	it("lets the admin date a match any time since 2020", () => {
		for (const playedAt of [NOW - 30 * DAY, EARLIEST_PLAYED_AT]) {
			expect(
				refusalOf(() => checkPlayedAt({ playedAt, now: NOW, admin: true })),
			).toBeNull()
		}
	})

	it("refuses a date in the future for everyone, past a few minutes of slack", () => {
		for (const admin of [false, true]) {
			expect(
				refusalOf(() =>
					checkPlayedAt({ playedAt: NOW + FUTURE_SLACK_MS, now: NOW, admin }),
				),
			).toBeNull()
			expect(
				refusalOf(() =>
					checkPlayedAt({ playedAt: NOW + DAY, now: NOW, admin }),
				),
			).toEqual({ status: 400, message: DATE_IN_FUTURE })
		}
	})

	it("refuses a date before 2020 and one no calendar has", () => {
		for (const playedAt of [EARLIEST_PLAYED_AT - 1, 1_000, -9e15]) {
			expect(
				refusalOf(() => checkPlayedAt({ playedAt, now: NOW, admin: true })),
			).toEqual({ status: 400, message: DATE_INVALID })
		}
		expect(
			refusalOf(() => checkPlayedAt({ playedAt: 9e15, now: NOW, admin: true })),
		).toEqual({ status: 400, message: DATE_IN_FUTURE })
	})
})

describe("checkDuration", () => {
	it("allows no length and lengths up to the cap", () => {
		for (const minutes of [null, undefined, 1, MAX_DURATION_MINUTES]) {
			expect(refusalOf(() => checkDuration(minutes))).toBeNull()
		}
	})

	it("refuses a length over the cap", () => {
		expect(refusalOf(() => checkDuration(MAX_DURATION_MINUTES + 1))).toEqual({
			status: 400,
			message: DURATION_TOO_LONG,
		})
	})
})
