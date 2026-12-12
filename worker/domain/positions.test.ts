import { describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import { computeRatings } from "./elo"
import {
	computePositionRatings,
	matchRoleOf,
	type PositionedMatch,
	positionStats,
	type Role,
	type RoleSwap,
	stretchesOf,
} from "./positions"

// Two-player sides start [Obrana, Útok], as every lineup API reads them.
const lineupRoles = (teams: string[][]) =>
	Object.fromEntries(
		teams
			.filter((team) => team.length === 2)
			.flatMap(
				([defense, attack]) =>
					[
						[defense, "defense"],
						[attack, "attack"],
					] as const,
			),
	)

type GameParams = {
	id: string
	playedAt?: number
	blue: string[]
	orange: string[]
	scoreBlue?: number
	scoreOrange?: number
	roles?: Record<string, Role>
	swaps?: RoleSwap[]
}

const game = ({
	id,
	playedAt = 1,
	blue,
	orange,
	scoreBlue,
	scoreOrange,
	roles = lineupRoles([blue, orange]),
	swaps = [],
}: GameParams): PositionedMatch => ({
	...finishedMatch({ id, playedAt, blue, orange, scoreBlue, scoreOrange }),
	roles,
	swaps,
})

const START = {
	a: "defense",
	b: "attack",
	c: "defense",
	d: "attack",
} as const

describe("stretchesOf", () => {
	it("keeps a match without swaps as one stretch in the starting positions", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 7,
				}),
			}),
		).toEqual([{ goalsBlue: 10, goalsOrange: 7, roles: START }])
	})

	it("cuts the match at a swap and flips only that side's positions", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 7,
					swaps: [{ side: "blue", scoreBlue: 4, scoreOrange: 3 }],
				}),
			}),
		).toEqual([
			{ goalsBlue: 4, goalsOrange: 3, roles: START },
			{
				goalsBlue: 6,
				goalsOrange: 4,
				roles: { ...START, a: "attack", b: "defense" },
			},
		])
	})

	it("follows several swaps of both sides, two at the same score cancelling", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 8,
					swaps: [
						{ side: "blue", scoreBlue: 2, scoreOrange: 1 },
						{ side: "orange", scoreBlue: 5, scoreOrange: 3 },
						{ side: "blue", scoreBlue: 7, scoreOrange: 6 },
						{ side: "blue", scoreBlue: 7, scoreOrange: 6 },
					],
				}),
			}),
		).toEqual([
			{ goalsBlue: 2, goalsOrange: 1, roles: START },
			{
				goalsBlue: 3,
				goalsOrange: 2,
				roles: { a: "attack", b: "defense", c: "defense", d: "attack" },
			},
			{
				goalsBlue: 2,
				goalsOrange: 3,
				roles: { a: "attack", b: "defense", c: "attack", d: "defense" },
			},
			{
				goalsBlue: 0,
				goalsOrange: 0,
				roles: { a: "defense", b: "attack", c: "attack", d: "defense" },
			},
			{
				goalsBlue: 3,
				goalsOrange: 2,
				roles: { a: "attack", b: "defense", c: "attack", d: "defense" },
			},
		])
	})

	it("starts with an empty stretch for a swap at 0:0", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 4,
					swaps: [{ side: "blue", scoreBlue: 0, scoreOrange: 0 }],
				}),
			}),
		).toEqual([
			{ goalsBlue: 0, goalsOrange: 0, roles: START },
			{
				goalsBlue: 10,
				goalsOrange: 4,
				roles: { ...START, a: "attack", b: "defense" },
			},
		])
	})

	it("ignores a swap of a side without positions", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 6,
					swaps: [
						{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
						{ side: "orange", scoreBlue: 4, scoreOrange: 3 },
					],
				}),
			}),
		).toEqual([
			{ goalsBlue: 4, goalsOrange: 3, roles: { c: "defense", d: "attack" } },
			{ goalsBlue: 6, goalsOrange: 3, roles: { c: "attack", d: "defense" } },
		])
	})

	it("clamps swap points to the final score and the previous point", () => {
		expect(
			stretchesOf({
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 6,
					swaps: [
						{ side: "blue", scoreBlue: 12, scoreOrange: 3 },
						{ side: "orange", scoreBlue: 5, scoreOrange: 2 },
					],
				}),
			}),
		).toEqual([
			{ goalsBlue: 10, goalsOrange: 3, roles: START },
			{
				goalsBlue: 0,
				goalsOrange: 0,
				roles: { ...START, a: "attack", b: "defense" },
			},
			{
				goalsBlue: 0,
				goalsOrange: 3,
				roles: { a: "attack", b: "defense", c: "attack", d: "defense" },
			},
		])
	})
})

describe("matchRoleOf", () => {
	type RolesOfParams = { players: string[]; match: PositionedMatch }

	const rolesOf = ({ players, match }: RolesOfParams) =>
		Object.fromEntries(
			players.map((playerId) => [playerId, matchRoleOf({ playerId, match })]),
		)

	it("is the starting position when nobody swapped", () => {
		expect(
			rolesOf({
				players: ["a", "b", "c", "d"],
				match: game({ id: "m1", blue: ["a", "b"], orange: ["c", "d"] }),
			}),
		).toEqual(START)
	})

	it("is the position held for more goals", () => {
		expect(
			rolesOf({
				players: ["a", "b", "c", "d"],
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 6,
					swaps: [{ side: "blue", scoreBlue: 2, scoreOrange: 1 }],
				}),
			}),
		).toEqual({ ...START, a: "attack", b: "defense" })
	})

	it("counts the other side's goals too", () => {
		// Obrana while orange scored 7, Útok for blue's 3 and orange's last 3.
		expect(
			matchRoleOf({
				playerId: "a",
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 3,
					scoreOrange: 10,
					swaps: [{ side: "blue", scoreBlue: 0, scoreOrange: 7 }],
				}),
			}),
		).toBe("defense")
	})

	it.each([
		{
			name: "8 goals each way",
			score: { scoreBlue: 10, scoreOrange: 6 },
			point: { scoreBlue: 6, scoreOrange: 2 },
		},
		{
			name: "no goals at all",
			score: { scoreBlue: 0, scoreOrange: 0 },
			point: { scoreBlue: 0, scoreOrange: 0 },
		},
	])("gives a tie to the starting position ($name)", ({ score, point }) => {
		expect(
			rolesOf({
				players: ["a", "b"],
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					...score,
					swaps: [{ side: "blue", ...point }],
				}),
			}),
		).toEqual({ a: "defense", b: "attack" })
	})

	it("ignores two swaps at the same score", () => {
		expect(
			matchRoleOf({
				playerId: "a",
				match: game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 7,
					swaps: [
						{ side: "blue", scoreBlue: 5, scoreOrange: 5 },
						{ side: "blue", scoreBlue: 5, scoreOrange: 5 },
					],
				}),
			}),
		).toBe("defense")
	})

	it("is null for a player without a starting position", () => {
		const handicap = game({ id: "m1", blue: ["a"], orange: ["c", "d"] })
		const old = game({
			id: "m2",
			blue: ["a", "b"],
			orange: ["c", "d"],
			roles: {},
		})

		expect(matchRoleOf({ playerId: "a", match: handicap })).toBeNull()
		expect(matchRoleOf({ playerId: "a", match: old })).toBeNull()
		expect(matchRoleOf({ playerId: "x", match: handicap })).toBeNull()
	})
})

describe("positionStats", () => {
	it("counts each game under the match position and each goal under the position held then", () => {
		const stats = positionStats({
			playerId: "a",
			matches: [
				game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 6,
				}),
				// a starts in Útok for 3:5, then plays Obrana for 7:2 and loses.
				game({
					id: "m2",
					playedAt: 2,
					blue: ["c", "d"],
					orange: ["b", "a"],
					scoreBlue: 10,
					scoreOrange: 7,
					swaps: [{ side: "orange", scoreBlue: 3, scoreOrange: 5 }],
				}),
			],
		})

		expect(stats).toEqual({
			defense: { played: 2, won: 1, lost: 1, goalsFor: 12, goalsAgainst: 13 },
			attack: { played: 0, won: 0, lost: 0, goalsFor: 5, goalsAgainst: 3 },
		})
	})

	it("counts only 2 na 2 matches", () => {
		const twoOnTwo = game({
			id: "m1",
			blue: ["a", "b"],
			orange: ["c", "d"],
			scoreBlue: 10,
			scoreOrange: 4,
		})
		const others = [
			game({ id: "m2", blue: ["a", "b"], orange: ["c"] }),
			game({
				id: "m3",
				blue: ["a"],
				orange: ["c"],
				roles: { a: "defense", c: "defense" },
			}),
		]

		expect(positionStats({ playerId: "a", matches: others })).toBeNull()
		expect(
			positionStats({ playerId: "a", matches: [twoOnTwo, ...others] }),
		).toEqual({
			defense: { played: 1, won: 1, lost: 0, goalsFor: 10, goalsAgainst: 4 },
			attack: { played: 0, won: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 },
		})
	})

	it("is null without a 2 na 2 match with a position", () => {
		const old = game({
			id: "m1",
			blue: ["a", "b"],
			orange: ["c", "d"],
			roles: {},
		})

		expect(positionStats({ playerId: "a", matches: [old] })).toBeNull()
		expect(positionStats({ playerId: "a", matches: [] })).toBeNull()
	})
})

describe("computePositionRatings", () => {
	// Two new teams, 10:5.
	const change = 28.6682

	it("moves only the position the player held, and counts its games", () => {
		const asDefender = game({
			id: "m1",
			blue: ["a", "b"],
			orange: ["c", "d"],
			scoreBlue: 10,
			scoreOrange: 5,
		})
		const asAttacker = game({
			id: "m2",
			playedAt: 2,
			blue: ["e", "f"],
			orange: ["b", "a"],
			scoreBlue: 10,
			scoreOrange: 5,
		})

		const first = computePositionRatings({ matches: [asDefender] })
		expect(first.defense.get("a")).toEqual({
			rating: expect.closeTo(1000 + change, 3),
			played: 1,
		})
		expect(first.attack.has("a")).toBe(false)

		const both = computePositionRatings({ matches: [asDefender, asAttacker] })
		expect(both.defense.get("a")).toEqual({
			rating: expect.closeTo(1000 + change, 3),
			played: 1,
		})
		expect(both.attack.get("a")).toEqual({
			rating: expect.closeTo(1000 - change, 3),
			played: 1,
		})
	})

	it("rates a match under the position held for more of it", () => {
		const { defense, attack } = computePositionRatings({
			matches: [
				game({
					id: "m1",
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 6,
					swaps: [{ side: "blue", scoreBlue: 2, scoreOrange: 1 }],
				}),
			],
		})

		expect([...defense.keys()].toSorted()).toEqual(["b", "c"])
		expect([...attack.keys()].toSorted()).toEqual(["a", "d"])
	})

	it.each<{ name: string; roles: Record<string, Role> }>([
		{
			name: "a player without a position",
			roles: { a: "defense", b: "attack", c: "defense" },
		},
		{
			name: "a side whose players hold the same position",
			roles: { a: "defense", b: "defense", c: "defense", d: "attack" },
		},
	])("skips a match with $name entirely", ({ roles }) => {
		const valid = game({ id: "m1", blue: ["a", "b"], orange: ["c", "d"] })
		const broken = game({
			id: "m2",
			playedAt: 2,
			blue: ["a", "b"],
			orange: ["c", "d"],
			roles,
		})

		expect(computePositionRatings({ matches: [broken] })).toEqual({
			defense: new Map(),
			attack: new Map(),
		})
		expect(computePositionRatings({ matches: [valid, broken] })).toEqual(
			computePositionRatings({ matches: [valid] }),
		)
	})

	it("ignores 2 na 1 and 1 na 1 matches", () => {
		expect(
			computePositionRatings({
				matches: [
					game({ id: "m1", blue: ["a", "b"], orange: ["c"] }),
					game({
						id: "m2",
						blue: ["a"],
						orange: ["c"],
						roles: { a: "defense", c: "attack" },
					}),
				],
			}),
		).toEqual({ defense: new Map(), attack: new Map() })
	})

	it("is the overall ELO over playerId:position players", () => {
		const { defense, attack } = computePositionRatings({
			matches: [
				// a: Obrana for 10 goals, Útok for 9.
				game({
					id: "m3",
					playedAt: 3,
					blue: ["d", "c"],
					orange: ["a", "b"],
					scoreBlue: 10,
					scoreOrange: 9,
					swaps: [{ side: "orange", scoreBlue: 8, scoreOrange: 2 }],
				}),
				game({
					id: "m1",
					playedAt: 1,
					blue: ["a", "b"],
					orange: ["c", "d"],
					scoreBlue: 10,
					scoreOrange: 7,
				}),
				// c and a swap at 1:1 and keep it.
				game({
					id: "m2",
					playedAt: 2,
					blue: ["c", "a"],
					orange: ["b", "d"],
					scoreBlue: 4,
					scoreOrange: 10,
					swaps: [{ side: "blue", scoreBlue: 1, scoreOrange: 1 }],
				}),
			],
		})

		const { ratings } = computeRatings({
			matches: [
				finishedMatch({
					id: "m1",
					playedAt: 1,
					blue: ["a:defense", "b:attack"],
					orange: ["c:defense", "d:attack"],
					scoreBlue: 10,
					scoreOrange: 7,
				}),
				finishedMatch({
					id: "m2",
					playedAt: 2,
					blue: ["c:attack", "a:defense"],
					orange: ["b:defense", "d:attack"],
					scoreBlue: 4,
					scoreOrange: 10,
				}),
				finishedMatch({
					id: "m3",
					playedAt: 3,
					blue: ["d:defense", "c:attack"],
					orange: ["a:defense", "b:attack"],
					scoreBlue: 10,
					scoreOrange: 9,
				}),
			],
		})

		expect(Object.fromEntries(defense)).toEqual({
			a: { rating: ratings.get("a:defense"), played: 3 },
			b: { rating: ratings.get("b:defense"), played: 1 },
			c: { rating: ratings.get("c:defense"), played: 1 },
			d: { rating: ratings.get("d:defense"), played: 1 },
		})
		expect(Object.fromEntries(attack)).toEqual({
			b: { rating: ratings.get("b:attack"), played: 2 },
			c: { rating: ratings.get("c:attack"), played: 2 },
			d: { rating: ratings.get("d:attack"), played: 2 },
		})
	})
})
