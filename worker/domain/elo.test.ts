import { describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import {
	computeRatingHistory,
	computeRatings,
	inPlayOrder,
	K,
	START_RATING,
	winChance,
} from "./elo"

describe("computeRatings", () => {
	it.each([
		{ scoreOrange: 9, change: 11.0904 },
		{ scoreOrange: 5, change: 28.6682 },
		{ scoreOrange: 0, change: 38.3663 },
	])(
		"moves $change points from loser to winner after a 10:$scoreOrange between two new players",
		({ scoreOrange, change }) => {
			const { ratings, deltas } = computeRatings({
				matches: [
					finishedMatch({
						id: "m1",
						playedAt: 1,
						blue: ["a"],
						orange: ["b"],
						scoreBlue: 10,
						scoreOrange,
					}),
				],
			})

			expect(Object.fromEntries(ratings)).toEqual({
				a: expect.closeTo(1000 + change, 3),
				b: expect.closeTo(1000 - change, 3),
			})
			expect(Object.fromEntries(deltas.get("m1")!)).toEqual({
				a: expect.closeTo(change, 3),
				b: expect.closeTo(-change, 3),
			})
		},
	)

	it.each([
		{ winner: "b", change: 13.5006 },
		{ winner: "a", change: 8.6801 },
	])(
		"still weighs who was expected to win: a 10:9 by $winner moves $change",
		({ winner, change }) => {
			const loser = winner === "a" ? "b" : "a"
			const { deltas } = computeRatings({
				matches: [
					finishedMatch({
						id: "m1",
						playedAt: 1,
						blue: ["a"],
						orange: ["b"],
						scoreBlue: 10,
						scoreOrange: 0,
					}),
					finishedMatch({
						id: "m2",
						playedAt: 2,
						blue: [winner],
						orange: [loser],
						scoreBlue: 10,
						scoreOrange: 9,
					}),
				],
			})

			expect(deltas.get("m2")?.get(winner)).toBeCloseTo(change, 3)
			expect(deltas.get("m2")?.get(loser)).toBeCloseTo(-change, 3)
		},
	)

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

		expect(Object.fromEntries(deltas.get("m2")!)).toEqual({
			c: expect.closeTo(-22.1807, 3),
			d: expect.closeTo(-22.1807, 3),
			a: expect.closeTo(22.1807, 3),
			b: expect.closeTo(22.1807, 3),
		})
		expect(Object.fromEntries(ratings)).toEqual({
			a: expect.closeTo(1050.8489, 3),
			b: expect.closeTo(993.5126, 3),
			c: expect.closeTo(977.8193, 3),
			d: expect.closeTo(977.8193, 3),
		})
	})

	it("rates one player against a pair by the pair's average", () => {
		const { ratings, deltas } = computeRatings({
			matches: [
				finishedMatch({
					id: "m1",
					playedAt: 1,
					blue: ["a"],
					orange: ["b", "c"],
					scoreBlue: 10,
					scoreOrange: 0,
				}),
			],
		})

		// Everyone starts at 1000, so the pair's average is 1000 and a win is expected half the time.
		const gain = K * Math.log(11) * (1 - 1 / (1 + 10 ** 0))
		expect(deltas.get("m1")?.get("a")).toBeCloseTo(gain, 6)
		expect(Object.fromEntries(ratings)).toEqual({
			a: expect.closeTo(1000 + gain, 6),
			b: expect.closeTo(1000 - gain, 6),
			c: expect.closeTo(1000 - gain, 6),
		})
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

describe("computeRatingHistory", () => {
	it("records the rating after every match in play order", () => {
		const matches = [
			finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
			finishedMatch({ id: "m2", playedAt: 2, blue: ["c"], orange: ["d"] }),
		]

		const history = computeRatingHistory({ matches })

		expect(history).toEqual([
			{
				playerId: "a",
				matchId: "m1",
				playedAt: 1,
				rating: expect.closeTo(1028.6682, 3),
			},
			{
				playerId: "b",
				matchId: "m1",
				playedAt: 1,
				rating: expect.closeTo(971.3318, 3),
			},
			{
				playerId: "c",
				matchId: "m2",
				playedAt: 2,
				rating: expect.closeTo(1028.6682, 3),
			},
			{
				playerId: "d",
				matchId: "m2",
				playedAt: 2,
				rating: expect.closeTo(971.3318, 3),
			},
		])
		const { ratings } = computeRatings({ matches })
		for (const [playerId, rating] of ratings) {
			const last = history.filter((point) => point.playerId === playerId).at(-1)
			expect(last?.rating).toBe(rating)
		}
	})
})

describe("inPlayOrder", () => {
	it("puts matches logged with the same time in the order they were entered", () => {
		const entered = ["m-c", "m-a", "m-b"].map((id, index) =>
			finishedMatch({
				id,
				playedAt: 5,
				createdAt: 100 + index,
				blue: ["a"],
				orange: ["b"],
			}),
		)

		expect(inPlayOrder(entered.toReversed()).map(({ id }) => id)).toEqual([
			"m-c",
			"m-a",
			"m-b",
		])
		expect(
			computeRatingHistory({ matches: entered.toReversed() })
				.filter((point) => point.playerId === "a")
				.map((point) => point.matchId),
		).toEqual(["m-c", "m-a", "m-b"])
	})

	it("still goes by the time played first", () => {
		const late = finishedMatch({
			id: "m1",
			playedAt: 2,
			createdAt: 1,
			blue: ["a"],
			orange: ["b"],
		})
		const early = finishedMatch({
			id: "m2",
			playedAt: 1,
			createdAt: 2,
			blue: ["a"],
			orange: ["b"],
		})

		expect(inPlayOrder([late, early]).map(({ id }) => id)).toEqual(["m2", "m1"])
	})
})

describe("winChance", () => {
	it("gives equal teams an even chance", () => {
		expect(winChance({ blue: [1100], orange: [1100] })).toBe(0.5)
		expect(winChance({ blue: [1200, 1000], orange: [1050, 1150] })).toBe(0.5)
	})

	it("favours the stronger side: 1236 against 1136 wins about 64 times in 100", () => {
		expect(winChance({ blue: [1236], orange: [1136] })).toBeCloseTo(0.64, 2)
		expect(winChance({ blue: [1136], orange: [1236] })).toBeCloseTo(0.36, 2)
	})

	it("rates a pair by its average, so a 2 na 1 weighs the pair against the one", () => {
		expect(winChance({ blue: [1300, 1100], orange: [1200] })).toBe(0.5)
		expect(winChance({ blue: [1094], orange: [1012, 968] })).toBeCloseTo(
			winChance({ blue: [1094], orange: [990] }),
			10,
		)
	})

	it("gives two players with no league game an even chance, never NaN", () => {
		expect(winChance({ blue: [START_RATING], orange: [START_RATING] })).toBe(
			0.5,
		)
		expect(
			winChance({ blue: [START_RATING, START_RATING], orange: [START_RATING] }),
		).toBe(0.5)
	})
})
