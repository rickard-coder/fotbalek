import { describe, expect, it } from "vitest"
import { teamChances } from "./win-chance"

const ratings = [
	{ playerId: "honza", rating: 1236 },
	{ playerId: "xx", rating: 1136 },
	{ playerId: "domca", rating: 1012 },
	{ playerId: "pitr", rating: 988 },
	{ playerId: "even", rating: 1000 },
]

describe("teamChances", () => {
	it("shows each side's chance in whole percent", () => {
		expect(teamChances({ ratings, blue: ["honza"], orange: ["xx"] })).toEqual({
			blue: 64,
			orange: 36,
		})
		expect(teamChances({ ratings, blue: ["xx"], orange: ["honza"] })).toEqual({
			blue: 36,
			orange: 64,
		})
	})

	it("averages a pair, so a 2 na 1 sets the pair against the one", () => {
		expect(
			teamChances({ ratings, blue: ["even"], orange: ["domca", "pitr"] }),
		).toEqual(teamChances({ ratings, blue: ["even"], orange: ["even"] }))
	})

	it("counts a player with no game in the league as a new one, never NaN", () => {
		expect(
			teamChances({ ratings: [], blue: ["new-a"], orange: ["new-b"] }),
		).toEqual({ blue: 50, orange: 50 })
		expect(
			teamChances({ ratings, blue: ["new-a", "new-b"], orange: ["even"] }),
		).toEqual({ blue: 50, orange: 50 })
		expect(
			teamChances({ ratings, blue: ["new-a"], orange: ["xx"] }).blue,
		).toBeLessThan(50)
	})

	it("always adds up to 100", () => {
		for (const blue of ratings) {
			for (const orange of ratings) {
				const chances = teamChances({
					ratings,
					blue: [blue.playerId],
					orange: [orange.playerId],
				})
				expect(chances.blue + chances.orange).toBe(100)
			}
		}
	})
})
