import { describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import { computeRatings, type FinishedMatch, K } from "../domain/elo"
import type { MatchMode } from "../domain/game-rules"
import { matchRatingChange, playerRatingChanges } from "./rating-changes"

const leagueOf = (matches: FinishedMatch[]) => ({
	matches,
	...computeRatings({ matches }),
})

const rankingOf = (matches: FinishedMatch[]) => {
	const inMode = (mode: MatchMode) =>
		leagueOf(matches.filter((found) => found.mode === mode))
	return {
		leagues: {
			"1v1": inMode("1v1"),
			"2v2": inMode("2v2"),
			"2v1": inMode("2v1"),
		},
	}
}

// Two new players: each side expects 0.5, so 10:0 moves K × ln 11 / 2.
const FIRST_WIN = K * Math.log(11) * 0.5

const first = finishedMatch({
	id: "m1",
	playedAt: 1_000,
	blue: ["a"],
	orange: ["b"],
	scoreBlue: 10,
	scoreOrange: 0,
})
const second = finishedMatch({
	id: "m2",
	playedAt: 2_000,
	blue: ["b"],
	orange: ["a"],
	scoreBlue: 10,
	scoreOrange: 7,
})
const doubles = finishedMatch({
	id: "m3",
	playedAt: 3_000,
	blue: ["a", "c"],
	orange: ["b", "d"],
	scoreBlue: 4,
	scoreOrange: 10,
})

describe("matchRatingChange", () => {
	it("gives each side its rounded change, the loser's the winner's negated", () => {
		const ranking = rankingOf([first])

		expect(matchRatingChange({ ranking, match: first })).toEqual({
			blue: Math.round(FIRST_WIN),
			orange: -Math.round(FIRST_WIN),
		})
		expect(Math.round(FIRST_WIN)).toBeGreaterThan(0)
	})

	it("reads the change of each match from its own league", () => {
		const ranking = rankingOf([first, second, doubles])

		const change = matchRatingChange({ ranking, match: doubles })

		// New in 2 na 2, both pairs start even whatever happened in 1 na 1.
		expect(change).toEqual({
			blue: -Math.round(K * Math.log(7) * 0.5),
			orange: Math.round(K * Math.log(7) * 0.5),
		})
	})

	it("is null for a match no league rated", () => {
		const ranking = rankingOf([first])

		expect(matchRatingChange({ ranking, match: second })).toBeNull()
		expect(
			matchRatingChange({ ranking, match: { ...first, mode: "2v2" } }),
		).toBeNull()
	})

	it("never gives a negative zero", () => {
		const ranking = {
			leagues: {
				...rankingOf([]).leagues,
				"1v1": {
					matches: [first],
					deltas: new Map([
						[
							"m1",
							new Map([
								["a", 0.2],
								["b", -0.2],
							]),
						],
					]),
				},
			},
		}

		const change = matchRatingChange({ ranking, match: first })

		expect(Object.is(change?.orange, 0)).toBe(true)
		expect(Object.is(change?.blue, 0)).toBe(true)
	})
})

describe("playerRatingChanges", () => {
	it("shows each player's rating before and after, blue first", () => {
		const ranking = rankingOf([first, second])

		const changes = playerRatingChanges({ ranking, match: second })

		const { ratings, deltas } = computeRatings({ matches: [first, second] })
		const shown = (playerId: string) => ({
			after: Math.round(ratings.get(playerId)!),
			change: Math.round(deltas.get("m2")!.get(playerId)!),
		})
		const [blue, orange] = changes!
		// "before" is "after" less the shown change, so the row always adds up.
		expect(blue).toEqual({
			playerId: "b",
			before: shown("b").after - shown("b").change,
			...shown("b"),
		})
		expect(orange).toEqual({
			playerId: "a",
			before: shown("a").after - shown("a").change,
			...shown("a"),
		})
		expect(blue!.change).toBeGreaterThan(0)
		expect(orange!.change).toBe(-blue!.change)
	})

	it("keeps the rating each player had right after the match, not today's", () => {
		const ranking = rankingOf([first, second])

		const changes = playerRatingChanges({ ranking, match: first })

		expect(changes).toEqual([
			{
				playerId: "a",
				before: 1000,
				after: Math.round(1000 + FIRST_WIN),
				change: Math.round(FIRST_WIN),
			},
			{
				playerId: "b",
				before: 1000,
				after: Math.round(1000 - FIRST_WIN),
				change: -Math.round(FIRST_WIN),
			},
		])
	})

	it("lists both players of a pair with the same change", () => {
		const ranking = rankingOf([first, second, doubles])

		const changes = playerRatingChanges({ ranking, match: doubles })!

		expect(changes.map((row) => row.playerId)).toEqual(["a", "c", "b", "d"])
		expect(new Set(changes.map((row) => row.change)).size).toBe(2)
		expect(changes.map((row) => row.before)).toEqual([1000, 1000, 1000, 1000])
	})

	it("is null for a match no league rated", () => {
		expect(
			playerRatingChanges({ ranking: rankingOf([first]), match: second }),
		).toBeNull()
	})
})
