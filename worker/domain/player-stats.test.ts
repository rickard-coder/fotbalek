import { describe, expect, it } from "vitest"
import { finishedMatch } from "../__support__/finished-match"
import { computeRatings, type FinishedMatch } from "./elo"
import { handicapRecord, leaderboard, playerStats } from "./player-stats"

type StatsOfParams = { playerId: string; matches: FinishedMatch[] }

const statsOf = ({ playerId, matches }: StatsOfParams) =>
	playerStats({ playerId, matches, ...computeRatings({ matches }) })

type DuelParams = {
	id: string
	playedAt: number
	blue: string[]
	orange: string[]
	blueWins: boolean
}

const duel = ({ id, playedAt, blue, orange, blueWins }: DuelParams) =>
	finishedMatch({
		id,
		playedAt,
		blue,
		orange,
		scoreBlue: blueWins ? 10 : 6,
		scoreOrange: blueWins ? 6 : 10,
	})

describe("playerStats", () => {
	it("counts games, goals and the win rate from the player's own side", () => {
		const stats = statsOf({
			playerId: "a",
			matches: [
				finishedMatch({
					id: "m1",
					playedAt: 1,
					blue: ["a"],
					orange: ["b"],
					scoreBlue: 10,
					scoreOrange: 5,
				}),
				finishedMatch({
					id: "m2",
					playedAt: 2,
					blue: ["b", "c"],
					orange: ["a", "e"],
					scoreBlue: 10,
					scoreOrange: 7,
				}),
				finishedMatch({
					id: "m3",
					playedAt: 3,
					blue: ["b"],
					orange: ["a"],
					scoreBlue: 9,
					scoreOrange: 10,
				}),
				finishedMatch({ id: "m4", playedAt: 4, blue: ["b"], orange: ["c"] }),
			],
		})

		expect(stats).toMatchObject({
			played: 3,
			won: 2,
			lost: 1,
			goalsFor: 27,
			goalsAgainst: 24,
			winRate: expect.closeTo(2 / 3),
		})
	})

	it("keeps the last 5 results in form, oldest first", () => {
		const results = [true, true, false, true, false, false, true]
		const matches = results.map((won, index) =>
			duel({
				id: `m${index}`,
				playedAt: index,
				blue: ["a"],
				orange: ["b"],
				blueWins: won,
			}),
		)

		expect(
			statsOf({ playerId: "a", matches: matches.toReversed() }).form,
		).toEqual(["P", "V", "P", "P", "V"])
	})

	it("counts the current run of equal results without a cap", () => {
		const results = [false, ...Array<boolean>(9).fill(true)]
		const runOf = (outcomes: boolean[]) =>
			statsOf({
				playerId: "a",
				matches: outcomes.map((won, index) =>
					duel({
						id: `m${index}`,
						playedAt: index,
						blue: ["a"],
						orange: ["b"],
						blueWins: won,
					}),
				),
			}).streak

		expect(runOf(results)).toEqual({ result: "V", count: 9 })
		expect(runOf([true, false, false])).toEqual({ result: "P", count: 2 })
		expect(runOf([])).toBeNull()
	})

	it("keeps the rating after each of the last 12 games in eloHistory", () => {
		const opponents = ["b", "c", "d"]
		const matches = Array.from({ length: 14 }, (_, index) =>
			duel({
				id: `m${index}`,
				playedAt: index,
				blue: ["a"],
				orange: [opponents[index % 3]],
				blueWins: index % 4 !== 1,
			}),
		)
		const replayed = matches
			.slice(2)
			.map(
				(_, index) =>
					computeRatings({ matches: matches.slice(0, index + 3) }).ratings.get(
						"a",
					) ?? 0,
			)

		expect(statsOf({ playerId: "a", matches }).eloHistory).toEqual(
			replayed.map((rating) => expect.closeTo(rating, 9)),
		)
	})

	it("picks the 2v2 partner with the most wins together, more games breaking a tie", () => {
		type TogetherParams = { partner: string; wins: number; games: number }

		const together = ({ partner, wins, games }: TogetherParams) =>
			Array.from({ length: games }, (_, index) =>
				duel({
					id: `${partner}${index}`,
					playedAt: index,
					blue: ["a", partner],
					orange: ["x", "y"],
					blueWins: index < wins,
				}),
			)

		expect(
			statsOf({
				playerId: "a",
				matches: [
					...together({ partner: "b", wins: 3, games: 3 }),
					...together({ partner: "c", wins: 3, games: 4 }),
					...together({ partner: "d", wins: 1, games: 6 }),
				],
			}).bestTeammate,
		).toEqual({ playerId: "c", played: 4, won: 3 })
	})

	it("has no best teammate without a 2v2 game", () => {
		expect(
			statsOf({
				playerId: "a",
				matches: [
					finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
				],
			}).bestTeammate,
		).toBeNull()
	})

	it("picks the opponent with the worst win rate against them over at least 2 games", () => {
		const games = [
			{ opponent: "b", won: true },
			{ opponent: "b", won: false },
			{ opponent: "b", won: false },
			{ opponent: "c", won: false },
			{ opponent: "d", won: true },
			{ opponent: "d", won: false },
		]

		expect(
			statsOf({
				playerId: "a",
				matches: games.map(({ opponent, won }, index) =>
					duel({
						id: `m${index}`,
						playedAt: index,
						blue: ["a"],
						orange: [opponent],
						blueWins: won,
					}),
				),
			}).toughestOpponent,
		).toEqual({ playerId: "b", won: 1, lost: 2 })
	})

	it("counts each player of an opposing 2v2 team as an opponent", () => {
		const matches = [
			...[0, 1, 2].map((index) =>
				duel({
					id: `solo${index}`,
					playedAt: index,
					blue: ["a"],
					orange: ["b"],
					blueWins: true,
				}),
			),
			...[3, 4].map((index) =>
				duel({
					id: `team${index}`,
					playedAt: index,
					blue: ["a", "e"],
					orange: ["b", "f"],
					blueWins: false,
				}),
			),
		]

		expect(statsOf({ playerId: "a", matches }).toughestOpponent).toEqual({
			playerId: "f",
			won: 0,
			lost: 2,
		})
	})

	it("has no toughest opponent for a player who never lost", () => {
		const matches = ["b", "b", "c", "c"].map((opponent, index) =>
			duel({
				id: `m${index}`,
				playedAt: index,
				blue: ["a"],
				orange: [opponent],
				blueWins: true,
			}),
		)

		expect(statsOf({ playerId: "a", matches }).toughestOpponent).toBeNull()
	})

	it("names the only opponent a player has lost to among two or more games", () => {
		const games = [
			{ opponent: "b", won: true },
			{ opponent: "b", won: true },
			{ opponent: "x", won: true },
			{ opponent: "x", won: false },
		]

		expect(
			statsOf({
				playerId: "a",
				matches: games.map(({ opponent, won }, index) =>
					duel({
						id: `m${index}`,
						playedAt: index,
						blue: ["a"],
						orange: [opponent],
						blueWins: won,
					}),
				),
			}).toughestOpponent,
		).toEqual({ playerId: "x", won: 1, lost: 1 })
	})

	it("has no toughest opponent until someone was met twice", () => {
		expect(
			statsOf({
				playerId: "a",
				matches: [
					finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
					finishedMatch({ id: "m2", playedAt: 2, blue: ["a"], orange: ["c"] }),
				],
			}).toughestOpponent,
		).toBeNull()
	})

	it("leaves matches without a length out of the length stats", () => {
		const stats = statsOf({
			playerId: "a",
			matches: [
				finishedMatch({
					id: "m1",
					playedAt: 1,
					blue: ["a"],
					orange: ["b"],
					durationMs: 60_000,
				}),
				finishedMatch({ id: "m2", playedAt: 2, blue: ["a"], orange: ["b"] }),
				finishedMatch({
					id: "m3",
					playedAt: 3,
					blue: ["a"],
					orange: ["b"],
					durationMs: 120_000,
				}),
			],
		})

		expect(stats).toMatchObject({
			avgDurationMs: 90_000,
			shortestMs: 60_000,
			longestMs: 120_000,
		})
	})

	it("has no length stats when no match has a length", () => {
		expect(
			statsOf({
				playerId: "a",
				matches: [
					finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
				],
			}),
		).toMatchObject({ avgDurationMs: null, shortestMs: null, longestMs: null })
	})
})

describe("leaderboard", () => {
	it("ranks players by rating and leaves out those with no games", () => {
		const matches = [
			finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["b"] }),
			finishedMatch({ id: "m2", playedAt: 2, blue: ["b"], orange: ["a"] }),
			finishedMatch({ id: "m3", playedAt: 3, blue: ["a"], orange: ["b"] }),
		]
		const { ratings } = computeRatings({ matches })

		expect(
			leaderboard({
				players: [
					{ id: "b", name: "Bára" },
					{ id: "c", name: "Cyril" },
					{ id: "a", name: "Adam" },
				],
				matches,
			}),
		).toEqual([
			{
				playerId: "a",
				rating: ratings.get("a"),
				played: 3,
				won: 2,
				lost: 1,
				form: ["V", "P", "V"],
			},
			{
				playerId: "b",
				rating: ratings.get("b"),
				played: 3,
				won: 1,
				lost: 2,
				form: ["P", "V", "P"],
			},
		])
	})

	it("orders players on the same rating by name in Czech", () => {
		const matches = [
			finishedMatch({ id: "m1", playedAt: 1, blue: ["a"], orange: ["x"] }),
			finishedMatch({ id: "m2", playedAt: 2, blue: ["b"], orange: ["y"] }),
		]

		expect(
			leaderboard({
				players: [
					{ id: "a", name: "Chrudoš" },
					{ id: "b", name: "Hugo" },
				],
				matches,
			}).map(({ playerId }) => playerId),
		).toEqual(["b", "a"])
	})
})

describe("handicapRecord", () => {
	it("counts a player's 2 na 1 wins and losses from their own side", () => {
		const matches = [
			duel({
				id: "h1",
				playedAt: 1,
				blue: ["solo"],
				orange: ["a", "b"],
				blueWins: true,
			}),
			duel({
				id: "h2",
				playedAt: 2,
				blue: ["solo"],
				orange: ["a", "b"],
				blueWins: true,
			}),
			duel({
				id: "h3",
				playedAt: 3,
				blue: ["solo"],
				orange: ["a", "b"],
				blueWins: false,
			}),
			duel({
				id: "d1",
				playedAt: 4,
				blue: ["solo"],
				orange: ["a"],
				blueWins: true,
			}),
		]

		expect(handicapRecord({ playerId: "solo", matches })).toEqual({
			won: 2,
			lost: 1,
		})
		expect(handicapRecord({ playerId: "a", matches })).toEqual({
			won: 1,
			lost: 2,
		})
	})

	it("is null without a 2 na 1 game", () => {
		const matches = [
			duel({
				id: "d1",
				playedAt: 1,
				blue: ["solo"],
				orange: ["a"],
				blueWins: true,
			}),
		]

		expect(handicapRecord({ playerId: "solo", matches })).toBeNull()
	})
})
