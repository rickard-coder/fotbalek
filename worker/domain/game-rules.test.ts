import { describe, expect, it } from "vitest"
import { checkFinalScore, checkLineup, GOAL, isWon, WIN_BY } from "./game-rules"

describe("checkFinalScore", () => {
	it("plays to 10, won by 2 clear goals", () => {
		expect(GOAL).toBe(10)
		expect(WIN_BY).toBe(2)
	})

	it.each([
		[10, 7, "blue"],
		[3, 10, "orange"],
		[10, 8, "blue"],
		[11, 9, "blue"],
		[10, 12, "orange"],
		[30, 28, "blue"],
		[99, 97, "blue"],
	] as const)("names the winner of %i:%i", (scoreBlue, scoreOrange, winner) => {
		expect(checkFinalScore({ scoreBlue, scoreOrange })).toEqual({
			ok: true,
			winner,
		})
	})

	it.each([
		[10, 9],
		[10, 10],
		[11, 10],
		[29, 30],
	])("refuses %i:%i, which nobody won by 2", (scoreBlue, scoreOrange) => {
		expect(checkFinalScore({ scoreBlue, scoreOrange })).toEqual({
			ok: false,
			message: "Vyhrát se musí o 2 góly.",
		})
	})

	it.each([
		[11, 8],
		[13, 10],
		[4, 12],
	])(
		"refuses %i:%i, played on past the winning goal",
		(scoreBlue, scoreOrange) => {
			expect(checkFinalScore({ scoreBlue, scoreOrange })).toEqual({
				ok: false,
				message:
					"Nad 10 se končí, jakmile jeden tým vede o 2 góly, třeba 12:10.",
			})
		},
	)

	it("refuses a score where nobody reached 10", () => {
		expect(checkFinalScore({ scoreBlue: 8, scoreOrange: 6 })).toEqual({
			ok: false,
			message: "Hraje se do 10, vítěz musí mít aspoň 10.",
		})
	})

	it("refuses a score over 99", () => {
		expect(checkFinalScore({ scoreBlue: 100, scoreOrange: 98 })).toEqual({
			ok: false,
			message: "Skóre může být nejvýš 99.",
		})
	})

	it("lets an edit keep a 10:9 stored before the win-by-2 rule, but not type one", () => {
		const stored = { scoreBlue: 10, scoreOrange: 9 }
		expect(checkFinalScore({ ...stored, stored })).toEqual({
			ok: true,
			winner: "blue",
		})
		expect(
			checkFinalScore({ scoreBlue: 9, scoreOrange: 10, stored }),
		).toMatchObject({ ok: false })
	})

	it("refuses a negative score", () => {
		expect(checkFinalScore({ scoreBlue: -1, scoreOrange: 10 })).toEqual({
			ok: false,
			message: "Skóre nemůže být záporné.",
		})
	})
})

describe("isWon", () => {
	it.each([
		[10, 8, true],
		[8, 10, true],
		[12, 10, true],
		[10, 0, true],
		[10, 9, false],
		[10, 10, false],
		[11, 10, false],
		[9, 0, false],
		[0, 0, false],
	])("%i:%i is won: %s", (scoreBlue, scoreOrange, won) => {
		expect(isWon({ scoreBlue, scoreOrange })).toBe(won)
	})
})

describe("checkLineup", () => {
	it("accepts one player a side in 1v1", () => {
		expect(checkLineup({ mode: "1v1", blue: ["a"], orange: ["b"] })).toEqual({
			ok: true,
		})
	})

	it("accepts two players a side in 2v2", () => {
		expect(
			checkLineup({ mode: "2v2", blue: ["a", "b"], orange: ["c", "d"] }),
		).toEqual({ ok: true })
	})

	it("refuses two players on a side in 1v1", () => {
		expect(
			checkLineup({ mode: "1v1", blue: ["a", "b"], orange: ["c"] }),
		).toEqual({
			ok: false,
			message: "V zápase 1 na 1 hraje za každý tým jeden hráč.",
		})
	})

	it("refuses one player on a side in 2v2", () => {
		expect(
			checkLineup({ mode: "2v2", blue: ["a", "b"], orange: ["c"] }),
		).toEqual({
			ok: false,
			message: "V zápase 2 na 2 hrají za každý tým dva hráči.",
		})
	})

	it("refuses the same player twice on one side", () => {
		expect(
			checkLineup({ mode: "2v2", blue: ["a", "a"], orange: ["b", "c"] }),
		).toEqual({ ok: false, message: "Hráč nemůže být v jednom týmu dvakrát." })
	})

	it("refuses the same player on both sides", () => {
		expect(
			checkLineup({ mode: "2v2", blue: ["a", "b"], orange: ["b", "c"] }),
		).toEqual({ ok: false, message: "Hráč nemůže hrát za oba týmy." })
	})

	it("accepts the pair on either side in 2v1", () => {
		expect(
			checkLineup({ mode: "2v1", blue: ["a", "b"], orange: ["c"] }),
		).toEqual({ ok: true })
		expect(
			checkLineup({ mode: "2v1", blue: ["a"], orange: ["b", "c"] }),
		).toEqual({ ok: true })
	})

	it("refuses a 2v1 with even sides", () => {
		const message =
			"V zápase 2 na 1 hraje za jeden tým jeden hráč a za druhý dva."
		expect(
			checkLineup({ mode: "2v1", blue: ["a", "b"], orange: ["c", "d"] }),
		).toEqual({ ok: false, message })
		expect(checkLineup({ mode: "2v1", blue: ["a"], orange: ["b"] })).toEqual({
			ok: false,
			message,
		})
	})

	it("refuses the solo player also in the pair in 2v1", () => {
		expect(
			checkLineup({ mode: "2v1", blue: ["a", "b"], orange: ["a"] }),
		).toEqual({ ok: false, message: "Hráč nemůže hrát za oba týmy." })
	})
})
