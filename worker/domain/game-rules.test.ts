import { describe, expect, it } from "vitest"
import { checkFinalScore, checkLineup, GOAL } from "./game-rules"

describe("checkFinalScore", () => {
	it("plays to 10", () => {
		expect(GOAL).toBe(10)
	})

	it("names blue the winner of 10:7", () => {
		expect(checkFinalScore({ scoreBlue: 10, scoreOrange: 7 })).toEqual({
			ok: true,
			winner: "blue",
		})
	})

	it("names orange the winner of 3:10", () => {
		expect(checkFinalScore({ scoreBlue: 3, scoreOrange: 10 })).toEqual({
			ok: true,
			winner: "orange",
		})
	})

	it("refuses a draw at 10:10", () => {
		expect(checkFinalScore({ scoreBlue: 10, scoreOrange: 10 })).toEqual({
			ok: false,
			message: "Oba týmy nemůžou mít 10.",
		})
	})

	it("refuses a score where nobody reached 10", () => {
		expect(checkFinalScore({ scoreBlue: 8, scoreOrange: 6 })).toEqual({
			ok: false,
			message: "Hraje se do 10, jeden tým musí mít 10.",
		})
	})

	it("refuses a score over 10", () => {
		expect(checkFinalScore({ scoreBlue: 11, scoreOrange: 9 })).toEqual({
			ok: false,
			message: "Skóre může být nejvýš 10.",
		})
	})

	it("refuses a negative score", () => {
		expect(checkFinalScore({ scoreBlue: -1, scoreOrange: 10 })).toEqual({
			ok: false,
			message: "Skóre nemůže být záporné.",
		})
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
