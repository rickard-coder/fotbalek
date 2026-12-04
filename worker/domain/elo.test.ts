import { describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import { computeRatings } from "./elo"

describe("computeRatings", () => {
	it("moves 16 points from loser to winner between two new players", () => {
		const { ratings, deltas } = computeRatings({
			matches: [
				finishedMatch({
					id: "m1",
					playedAt: 1,
					blue: ["a"],
					orange: ["b"],
					scoreBlue: 10,
					scoreOrange: 5,
				}),
			],
		})

		expect(ratings).toEqual(
			new Map([
				["a", 1016],
				["b", 984],
			]),
		)
		expect(deltas.get("m1")).toEqual(
			new Map([
				["a", 16],
				["b", -16],
			]),
		)
	})

	it("rates a 2v2 team by its average and gives each player the team's change", () => {
		const { ratings, deltas } = computeRatings({
			matches: [
				finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
				finishedMatch({
					id: "m2",
					playedAt: 2,
					blue: ["c", "d"],
					orange: ["a", "b"],
					scoreBlue: 7,
					scoreOrange: 10,
				}),
			],
		})

		expect(deltas.get("m2")).toEqual(
			new Map([
				["c", -16],
				["d", -16],
				["a", 16],
				["b", 16],
			]),
		)
		expect(ratings).toEqual(
			new Map([
				["a", 1032],
				["b", 1000],
				["c", 984],
				["d", 984],
			]),
		)
	})

	it("replays matches in played-at order whatever order they come in", () => {
		const first = finishedMatch({
			id: "m1",
			playedAt: 1,
			blue: ["a"],
			orange: ["b"],
		})
		const second = finishedMatch({
			id: "m2",
			playedAt: 2,
			blue: ["b"],
			orange: ["c"],
		})
		const third = finishedMatch({
			id: "m3",
			playedAt: 3,
			blue: ["a"],
			orange: ["c"],
			scoreBlue: 4,
			scoreOrange: 10,
		})

		expect(computeRatings({ matches: [third, first, second] })).toEqual(
			computeRatings({ matches: [first, second, third] }),
		)
	})
})
