import { describe, expect, it } from "vitest"
import { leaderOf, type ResultMatch, standings } from "./standings"

type ResultParams = { id: string; blue: string; orange: string; score: string }

const result = ({ id, blue, orange, score }: ResultParams) => {
	const [scoreBlue, scoreOrange] = score.split(":").map(Number)
	return {
		id,
		blueEntrantId: blue,
		orangeEntrantId: orange,
		scoreBlue,
		scoreOrange,
	} satisfies ResultMatch
}

describe("standings", () => {
	it("gives 3 points for a win and none for a loss", () => {
		expect(
			standings({
				entrants: [
					{ id: "a", name: "Adam" },
					{ id: "b", name: "Bára" },
				],
				matches: [result({ id: "m1", blue: "b", orange: "a", score: "4:10" })],
			}),
		).toEqual([
			{
				entrantId: "a",
				played: 1,
				won: 1,
				lost: 0,
				goalsFor: 10,
				goalsAgainst: 4,
				diff: 6,
				points: 3,
			},
			{
				entrantId: "b",
				played: 1,
				won: 0,
				lost: 1,
				goalsFor: 4,
				goalsAgainst: 10,
				diff: -6,
				points: 0,
			},
		])
	})

	it("breaks ties by goal difference, then goals for, then Czech name order", () => {
		const games = [
			["adam", "10:9"],
			["adam", "10:9"],
			["bara", "10:0"],
			["bara", "5:10"],
			["cyril", "10:8"],
			["cyril", "9:10"],
			["dana", "10:4"],
			["dana", "4:10"],
			["emil", "10:5"],
			["emil", "5:10"],
			["hugo", "0:10"],
			["chrudos", "0:10"],
		]

		expect(
			standings({
				entrants: [
					{ id: "chrudos", name: "Chrudoš" },
					{ id: "hugo", name: "Hugo" },
					{ id: "emil", name: "Emil" },
					{ id: "dana", name: "Dana" },
					{ id: "cyril", name: "Cyril" },
					{ id: "bara", name: "Bára" },
					{ id: "adam", name: "Adam" },
				],
				matches: games.map(([entrantId, score], index) =>
					result({ id: `m${index}`, blue: entrantId, orange: "rival", score }),
				),
			}).map(({ entrantId }) => entrantId),
		).toEqual(["adam", "bara", "cyril", "emil", "dana", "hugo", "chrudos"])
	})

	it("keeps a match against an entrant who left in the other entrant's row", () => {
		const [row] = standings({
			entrants: [{ id: "a", name: "Adam" }],
			matches: [result({ id: "m1", blue: "a", orange: "gone", score: "10:3" })],
		})

		expect(row).toMatchObject({ entrantId: "a", played: 1, points: 3 })
	})
})

describe("leaderOf", () => {
	const table = (games: [string, string][]) =>
		standings({
			entrants: [
				{ id: "a", name: "Adam" },
				{ id: "b", name: "Bára" },
			],
			matches: games.map(([blue, score], index) =>
				result({ id: `m${index}`, blue, orange: "rival", score }),
			),
		})

	it("is the first row when something puts it ahead", () => {
		expect(
			leaderOf(
				table([
					["a", "10:6"],
					["b", "10:5"],
				]),
			),
		).toBe("b")
	})

	it("is nobody when only the name puts a row first", () => {
		expect(
			leaderOf(
				table([
					["a", "10:6"],
					["b", "10:6"],
				]),
			),
		).toBeNull()
	})

	it("is nobody in an empty table", () => {
		expect(leaderOf([])).toBeNull()
	})
})
