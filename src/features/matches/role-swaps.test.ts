import { describe, expect, it } from "vitest"
import type { RoleSwap } from "../../../worker/domain/positions"
import {
	checkFormSwaps,
	inPlayOrder,
	mirrorSwaps,
	nextSwapScore,
	pairSides,
	pairSwaps,
	sameSwaps,
	swapTop,
} from "./role-swaps"

const seat = (id: string) => ({ id, name: id.toUpperCase() })

const swap = (
	side: RoleSwap["side"],
	scoreBlue: number,
	scoreOrange: number,
): RoleSwap => ({ side, scoreBlue, scoreOrange })

describe("inPlayOrder", () => {
	it("orders the swaps of both pairs by score", () => {
		expect(
			inPlayOrder([
				swap("blue", 7, 5),
				swap("orange", 2, 1),
				swap("blue", 5, 3),
			]),
		).toEqual([swap("orange", 2, 1), swap("blue", 5, 3), swap("blue", 7, 5)])
	})

	it("keeps swaps at the same score in the order they were added", () => {
		expect(inPlayOrder([swap("orange", 4, 4), swap("blue", 4, 4)])).toEqual([
			swap("orange", 4, 4),
			swap("blue", 4, 4),
		])
	})
})

describe("sameSwaps", () => {
	it("compares side and score of every swap in order", () => {
		expect(sameSwaps([swap("blue", 5, 3)], [swap("blue", 5, 3)])).toBe(true)
		expect(sameSwaps([swap("blue", 5, 3)], [swap("orange", 5, 3)])).toBe(false)
		expect(sameSwaps([swap("blue", 5, 3)], [swap("blue", 5, 4)])).toBe(false)
		expect(sameSwaps([], [swap("blue", 5, 3)])).toBe(false)
	})
})

describe("mirrorSwaps", () => {
	it("moves each swap to the other side with the scores turned around", () => {
		expect(mirrorSwaps([swap("blue", 5, 3)])).toEqual([swap("orange", 3, 5)])
	})
})

describe("pairSides", () => {
	it("names the sides with two slots", () => {
		expect(pairSides({ blue: [seat("a"), null], orange: [seat("b")] })).toEqual(
			["blue"],
		)
		expect(pairSides({ blue: [seat("a")], orange: [seat("b")] })).toEqual([])
	})
})

describe("pairSwaps", () => {
	it("drops the swaps of a side that is no longer a pair", () => {
		expect(
			pairSwaps({
				blue: [seat("a"), seat("b")],
				orange: [seat("c")],
				swaps: [swap("blue", 2, 1), swap("orange", 5, 3)],
			}),
		).toEqual([swap("blue", 2, 1)])
	})
})

describe("checkFormSwaps", () => {
	const doubles = {
		blue: [seat("a"), seat("b")],
		orange: [seat("c"), seat("d")],
		scoreBlue: 10,
		scoreOrange: 6,
	}

	it("accepts swaps entered out of order when they can follow each other", () => {
		expect(
			checkFormSwaps({
				...doubles,
				swaps: [swap("orange", 8, 6), swap("blue", 5, 3)],
			}),
		).toEqual({ ok: true })
	})

	it("refuses a swap past the final score", () => {
		expect(
			checkFormSwaps({ ...doubles, swaps: [swap("blue", 5, 7)] }),
		).toMatchObject({ ok: false })
	})

	it("refuses swaps that cannot follow each other", () => {
		expect(
			checkFormSwaps({
				...doubles,
				swaps: [swap("blue", 5, 3), swap("orange", 3, 5)],
			}),
		).toMatchObject({ ok: false })
	})

	it("refuses a swap of the solo player in 2v1", () => {
		expect(
			checkFormSwaps({
				...doubles,
				orange: [seat("c")],
				swaps: [swap("orange", 5, 3)],
			}),
		).toEqual({ ok: false, message: "This team has no positions." })
	})
})

describe("nextSwapScore", () => {
	it("starts the first swap halfway through the match", () => {
		expect(
			nextSwapScore({
				side: "blue",
				swaps: [],
				scoreBlue: 10,
				scoreOrange: 7,
			}),
		).toEqual({ scoreBlue: 5, scoreOrange: 3 })
	})

	it("never starts before the last swap of either pair", () => {
		expect(
			nextSwapScore({
				side: "orange",
				swaps: [swap("blue", 2, 5), swap("orange", 1, 1)],
				scoreBlue: 10,
				scoreOrange: 7,
			}),
		).toEqual({ scoreBlue: 5, scoreOrange: 5 })
	})

	it("starts a second swap of the same pair one goal later, for the side with more goals to come", () => {
		const swaps = [swap("blue", 5, 3)]

		expect(
			nextSwapScore({ side: "blue", swaps, scoreBlue: 10, scoreOrange: 6 }),
		).toEqual({ scoreBlue: 6, scoreOrange: 3 })
		expect(
			nextSwapScore({
				side: "blue",
				swaps: [swap("blue", 3, 5)],
				scoreBlue: 6,
				scoreOrange: 10,
			}),
		).toEqual({ scoreBlue: 3, scoreOrange: 6 })
		expect(
			nextSwapScore({ side: "orange", swaps, scoreBlue: 10, scoreOrange: 6 }),
		).toEqual({ scoreBlue: 5, scoreOrange: 3 })
	})

	it("keeps a later swap below 10", () => {
		expect(
			nextSwapScore({
				side: "blue",
				swaps: [swap("blue", 9, 2)],
				scoreBlue: 10,
				scoreOrange: 3,
			}),
		).toEqual({ scoreBlue: 9, scoreOrange: 3 })
		expect(
			nextSwapScore({
				side: "orange",
				swaps: [swap("orange", 9, 3)],
				scoreBlue: 10,
				scoreOrange: 3,
			}),
		).toEqual({ scoreBlue: 9, scoreOrange: 3 })
	})

	it("starts halfway through an overtime and moves on to a score still in play", () => {
		expect(
			nextSwapScore({
				side: "blue",
				swaps: [],
				scoreBlue: 12,
				scoreOrange: 10,
			}),
		).toEqual({ scoreBlue: 6, scoreOrange: 5 })
		// 16:14 of a 30:28 had ended the match, so the later swap goes to 15:15.
		expect(
			nextSwapScore({
				side: "blue",
				swaps: [swap("blue", 15, 14)],
				scoreBlue: 30,
				scoreOrange: 28,
			}),
		).toEqual({ scoreBlue: 15, scoreOrange: 15 })
	})
})

describe("swapTop", () => {
	it("keeps each side below the winner's final score", () => {
		expect(swapTop({ scoreBlue: 10, scoreOrange: 3 })).toEqual({
			scoreBlue: 9,
			scoreOrange: 3,
		})
		expect(swapTop({ scoreBlue: 12, scoreOrange: 10 })).toEqual({
			scoreBlue: 11,
			scoreOrange: 10,
		})
		expect(swapTop({ scoreBlue: 0, scoreOrange: 0 })).toEqual({
			scoreBlue: 0,
			scoreOrange: 0,
		})
	})
})
