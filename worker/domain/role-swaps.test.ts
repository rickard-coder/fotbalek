import { describe, expect, it } from "vitest"
import type { RoleSwap } from "./positions"
import { checkRoleSwaps, normaliseRoleSwaps } from "./role-swaps"

const PAIRS = [
	{ side: "blue", role: "defense" },
	{ side: "blue", role: "attack" },
	{ side: "orange", role: "defense" },
	{ side: "orange", role: "attack" },
] as const

const TWO_ON_ONE = [
	{ side: "blue", role: "defense" },
	{ side: "blue", role: "attack" },
	{ side: "orange", role: null },
] as const

const NOT_THERE = "Prohození pozic musí být při stavu, který v zápase nastal."
const OUT_OF_ORDER = "Prohození pozic musí jít po sobě podle skóre."

describe("checkRoleSwaps", () => {
	it("accepts no swaps, even without positions", () => {
		expect(
			checkRoleSwaps({
				seats: [
					{ side: "blue", role: null },
					{ side: "orange", role: null },
				],
				scoreBlue: 10,
				scoreOrange: 4,
				swaps: [],
			}),
		).toEqual({ ok: true })
	})

	it("accepts swaps of both pairs in score order, ties included", () => {
		expect(
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 10,
				scoreOrange: 7,
				swaps: [
					{ side: "blue", scoreBlue: 0, scoreOrange: 0 },
					{ side: "orange", scoreBlue: 3, scoreOrange: 2 },
					{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
					{ side: "blue", scoreBlue: 9, scoreOrange: 7 },
				],
			}),
		).toEqual({ ok: true })
	})

	it("refuses a swap of the 2 na 1 solo side", () => {
		expect(
			checkRoleSwaps({
				seats: [...TWO_ON_ONE],
				scoreBlue: 10,
				scoreOrange: 4,
				swaps: [{ side: "orange", scoreBlue: 2, scoreOrange: 1 }],
			}),
		).toEqual({ ok: false, message: "Tenhle tým nemá pozice." })
	})

	it("refuses a swap in 1 na 1", () => {
		expect(
			checkRoleSwaps({
				seats: [
					{ side: "blue", role: null },
					{ side: "orange", role: null },
				],
				scoreBlue: 10,
				scoreOrange: 4,
				swaps: [{ side: "blue", scoreBlue: 2, scoreOrange: 1 }],
			}),
		).toEqual({ ok: false, message: "Tenhle tým nemá pozice." })
	})

	it("refuses a swap past the final score of either side", () => {
		for (const swap of [
			{ side: "blue", scoreBlue: 11, scoreOrange: 1 },
			{ side: "blue", scoreBlue: 5, scoreOrange: 5 },
		] as const) {
			expect(
				checkRoleSwaps({
					seats: [...PAIRS],
					scoreBlue: 10,
					scoreOrange: 4,
					swaps: [swap],
				}),
			).toEqual({ ok: false, message: NOT_THERE })
		}
	})

	it("refuses a swap at or after the end of a 10:5, and takes one just before it", () => {
		const atScore = (swap: RoleSwap) =>
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 10,
				scoreOrange: 5,
				swaps: [swap],
			})

		for (const swap of [
			{ side: "blue", scoreBlue: 10, scoreOrange: 0 },
			{ side: "orange", scoreBlue: 10, scoreOrange: 5 },
			{ side: "blue", scoreBlue: 9, scoreOrange: 6 },
		] as const) {
			expect(atScore(swap)).toEqual({ ok: false, message: NOT_THERE })
		}
		expect(atScore({ side: "blue", scoreBlue: 9, scoreOrange: 5 })).toEqual({
			ok: true,
		})
	})

	it("refuses a swap at or after the end when orange wins", () => {
		expect(
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 3,
				scoreOrange: 10,
				swaps: [{ side: "orange", scoreBlue: 3, scoreOrange: 10 }],
			}),
		).toEqual({ ok: false, message: NOT_THERE })
	})

	it("takes a swap in the overtime of a 12:10, never at a score that ended it", () => {
		const atScore = (swap: RoleSwap) =>
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 12,
				scoreOrange: 10,
				swaps: [swap],
			})

		for (const swap of [
			{ side: "blue", scoreBlue: 10, scoreOrange: 9 },
			{ side: "blue", scoreBlue: 10, scoreOrange: 10 },
			{ side: "orange", scoreBlue: 11, scoreOrange: 10 },
		] as const) {
			expect(atScore(swap)).toEqual({ ok: true })
		}
		for (const swap of [
			{ side: "blue", scoreBlue: 10, scoreOrange: 8 },
			{ side: "blue", scoreBlue: 11, scoreOrange: 9 },
			{ side: "blue", scoreBlue: 12, scoreOrange: 10 },
		] as const) {
			expect(atScore(swap)).toEqual({ ok: false, message: NOT_THERE })
		}
	})

	it("refuses the same side swapping twice at one score", () => {
		expect(
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 10,
				scoreOrange: 4,
				swaps: [
					{ side: "blue", scoreBlue: 4, scoreOrange: 2 },
					{ side: "orange", scoreBlue: 4, scoreOrange: 2 },
					{ side: "blue", scoreBlue: 4, scoreOrange: 2 },
				],
			}),
		).toEqual({ ok: false, message: NOT_THERE })
	})

	it("refuses a negative score", () => {
		expect(
			checkRoleSwaps({
				seats: [...PAIRS],
				scoreBlue: 10,
				scoreOrange: 4,
				swaps: [{ side: "blue", scoreBlue: -1, scoreOrange: 0 }],
			}),
		).toEqual({ ok: false, message: NOT_THERE })
	})

	it("refuses a swap that goes back in either score", () => {
		for (const later of [
			{ side: "orange", scoreBlue: 2, scoreOrange: 3 },
			{ side: "orange", scoreBlue: 5, scoreOrange: 1 },
		] as const) {
			expect(
				checkRoleSwaps({
					seats: [...PAIRS],
					scoreBlue: 10,
					scoreOrange: 4,
					swaps: [{ side: "blue", scoreBlue: 3, scoreOrange: 2 }, later],
				}),
			).toEqual({ ok: false, message: OUT_OF_ORDER })
		}
	})
})

describe("normaliseRoleSwaps", () => {
	const swap = (
		side: RoleSwap["side"],
		scoreBlue: number,
		scoreOrange: number,
	): RoleSwap => ({ side, scoreBlue, scoreOrange })

	it("keeps swaps that could have happened as they are", () => {
		const swaps = [swap("blue", 3, 2), swap("orange", 3, 2), swap("blue", 9, 5)]

		expect(
			normaliseRoleSwaps({ swaps, scoreBlue: 10, scoreOrange: 5 }),
		).toEqual(swaps)
	})

	it("cancels two swaps of one side at one score, keeping the last of an odd number", () => {
		expect(
			normaliseRoleSwaps({
				swaps: [
					swap("blue", 3, 2),
					swap("orange", 3, 2),
					swap("blue", 3, 2),
					swap("orange", 5, 4),
					swap("orange", 5, 4),
					swap("orange", 5, 4),
				],
				scoreBlue: 10,
				scoreOrange: 7,
			}),
		).toEqual([swap("orange", 3, 2), swap("orange", 5, 4)])
	})

	it("drops a swap at a side's 10, after which nothing was played", () => {
		expect(
			normaliseRoleSwaps({
				swaps: [swap("blue", 4, 4), swap("blue", 10, 5)],
				scoreBlue: 10,
				scoreOrange: 5,
			}),
		).toEqual([swap("blue", 4, 4)])
	})

	it("keeps a swap at 10:10 of an overtime, and drops one at a won score", () => {
		expect(
			normaliseRoleSwaps({
				swaps: [swap("blue", 10, 10), swap("orange", 10, 8)],
				scoreBlue: 12,
				scoreOrange: 10,
			}),
		).toEqual([swap("blue", 10, 10)])
	})

	it("pulls swaps down to a lower score first, so ones that meet there cancel", () => {
		expect(
			normaliseRoleSwaps({
				swaps: [swap("blue", 9, 5), swap("orange", 9, 5), swap("blue", 10, 5)],
				scoreBlue: 9,
				scoreOrange: 5,
			}),
		).toEqual([swap("orange", 9, 5)])
	})
})
