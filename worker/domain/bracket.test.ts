import { describe, expect, it } from "vitest"
import {
	type BracketMatch,
	bracketSeeds,
	canEditBracketResult,
	deriveBracket,
} from "./bracket"

type PlayedParams = {
	id: string
	round: number
	slot: number
	winner: string
	loser: string
}

const played = ({ id, round, slot, winner, loser }: PlayedParams) =>
	({
		id,
		round,
		slot,
		blueEntrantId: loser,
		orangeEntrantId: winner,
		scoreBlue: 6,
		scoreOrange: 10,
	}) satisfies BracketMatch

const pending = { winner: null, matchId: null, walkover: false }

const fourSeeds = ["s1", "s2", "s3", "s4"]

const semisAndFinal = [
	played({ id: "semi1", round: 1, slot: 0, winner: "s4", loser: "s1" }),
	played({ id: "semi2", round: 1, slot: 1, winner: "s2", loser: "s3" }),
	played({ id: "final", round: 2, slot: 0, winner: "s2", loser: "s4" }),
]

describe("deriveBracket", () => {
	it("pairs 4 seeds into semi-finals 1v4 and 2v3, then the final", () => {
		expect(
			deriveBracket({ seeds: fourSeeds, matches: [], withdrawn: new Set() }),
		).toEqual([
			{ round: 1, slot: 0, a: "s1", b: "s4", ...pending },
			{ round: 1, slot: 1, a: "s2", b: "s3", ...pending },
			{ round: 2, slot: 0, a: null, b: null, ...pending },
		])
	})

	it("advances the winners of played matches", () => {
		expect(
			deriveBracket({
				seeds: fourSeeds,
				matches: semisAndFinal,
				withdrawn: new Set(),
			}),
		).toEqual([
			{
				round: 1,
				slot: 0,
				a: "s1",
				b: "s4",
				winner: "s4",
				matchId: "semi1",
				walkover: false,
			},
			{
				round: 1,
				slot: 1,
				a: "s2",
				b: "s3",
				winner: "s2",
				matchId: "semi2",
				walkover: false,
			},
			{
				round: 2,
				slot: 0,
				a: "s4",
				b: "s2",
				winner: "s2",
				matchId: "final",
				walkover: false,
			},
		])
	})

	it("seeds 8 so that 1 and 2 can only meet in the final", () => {
		const firstRound = deriveBracket({
			seeds: ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"],
			matches: [],
			withdrawn: new Set(),
		})
			.filter(({ round }) => round === 1)
			.map(({ a, b }) => [a, b])

		expect(firstRound).toEqual([
			["s1", "s8"],
			["s4", "s5"],
			["s3", "s6"],
			["s2", "s7"],
		])
	})

	it("fills 5 seeds into a bracket of 8 where the top 3 seeds get byes", () => {
		expect(
			deriveBracket({
				seeds: ["s1", "s2", "s3", "s4", "s5"],
				matches: [],
				withdrawn: new Set(),
			}),
		).toEqual([
			{ round: 1, slot: 0, a: "s1", b: null, ...pending, winner: "s1" },
			{ round: 1, slot: 1, a: "s4", b: "s5", ...pending },
			{ round: 1, slot: 2, a: "s3", b: null, ...pending, winner: "s3" },
			{ round: 1, slot: 3, a: "s2", b: null, ...pending, winner: "s2" },
			{ round: 2, slot: 0, a: "s1", b: null, ...pending },
			{ round: 2, slot: 1, a: "s3", b: "s2", ...pending },
			{ round: 3, slot: 0, a: null, b: null, ...pending },
		])
	})

	it("gives a withdrawn entrant's pending match to the opponent by walkover", () => {
		expect(
			deriveBracket({
				seeds: fourSeeds,
				matches: [],
				withdrawn: new Set(["s4"]),
			}),
		).toEqual([
			{
				round: 1,
				slot: 0,
				a: "s1",
				b: "s4",
				winner: "s1",
				matchId: null,
				walkover: true,
			},
			{ round: 1, slot: 1, a: "s2", b: "s3", ...pending },
			{ round: 2, slot: 0, a: "s1", b: null, ...pending },
		])
	})

	it("keeps a match the withdrawn entrant already won and forfeits the next", () => {
		const slots = deriveBracket({
			seeds: fourSeeds,
			matches: semisAndFinal.slice(0, 2),
			withdrawn: new Set(["s4"]),
		})

		expect(slots[0]).toMatchObject({ winner: "s4", matchId: "semi1" })
		expect(slots[2]).toEqual({
			round: 2,
			slot: 0,
			a: "s4",
			b: "s2",
			winner: "s2",
			matchId: null,
			walkover: true,
		})
	})

	it("advances nobody when both entrants withdrew, and the next opponent walks over", () => {
		const slots = deriveBracket({
			seeds: fourSeeds,
			matches: [
				played({ id: "semi1", round: 1, slot: 0, winner: "s1", loser: "s4" }),
			],
			withdrawn: new Set(["s2", "s3"]),
		})

		expect(slots.slice(1)).toEqual([
			{
				round: 1,
				slot: 1,
				a: "s2",
				b: "s3",
				winner: null,
				matchId: null,
				walkover: true,
			},
			{
				round: 2,
				slot: 0,
				a: "s1",
				b: null,
				winner: "s1",
				matchId: null,
				walkover: true,
			},
		])
	})

	it("has no bracket below 2 seeds", () => {
		expect(
			deriveBracket({ seeds: ["s1"], matches: [], withdrawn: new Set() }),
		).toEqual([])
	})
})

describe("bracketSeeds", () => {
	const entrants = [
		{ id: "c", seed: 3 },
		{ id: "a", seed: 1 },
		{ id: "b", seed: 2 },
	]
	const groupStandings = ["e", "d", "a", "c", "b"].map((entrantId) => ({
		entrantId,
	}))

	it("takes a knockout's entrants in seed order", () => {
		expect(
			bracketSeeds({
				format: "knockout",
				entrants,
				groupStandings: [],
				bracketOrder: null,
			}),
		).toEqual(["a", "b", "c"])
	})

	it("takes a knockout's bracket order when one was set by hand", () => {
		expect(
			bracketSeeds({
				format: "knockout",
				entrants,
				groupStandings: [],
				bracketOrder: ["c", "a", "b"],
			}),
		).toEqual(["c", "a", "b"])
	})

	it("takes the top 4 of the group standings", () => {
		expect(
			bracketSeeds({
				format: "group_knockout",
				entrants,
				groupStandings,
				bracketOrder: null,
			}),
		).toEqual(["e", "d", "a", "c"])
	})

	it("takes the bracket order when one was set by hand", () => {
		expect(
			bracketSeeds({
				format: "group_knockout",
				entrants,
				groupStandings,
				bracketOrder: ["d", "e", "c", "a"],
			}),
		).toEqual(["d", "e", "c", "a"])
	})

	it("has no seeds for a round robin", () => {
		expect(
			bracketSeeds({
				format: "round_robin",
				entrants,
				groupStandings,
				bracketOrder: null,
			}),
		).toEqual([])
	})
})

describe("canEditBracketResult", () => {
	type SlotsWithParams = { matches: BracketMatch[] }

	const slotsWith = ({ matches }: SlotsWithParams) =>
		deriveBracket({ seeds: fourSeeds, matches, withdrawn: new Set() })

	it("refuses to flip a semi-final whose winner already played the final", () => {
		expect(
			canEditBracketResult({
				slots: slotsWith({ matches: semisAndFinal }),
				matchId: "semi1",
				newWinner: "s1",
			}),
		).toBe(false)
	})

	it("lets a semi-final flip while the final is unplayed", () => {
		expect(
			canEditBracketResult({
				slots: slotsWith({ matches: semisAndFinal.slice(0, 2) }),
				matchId: "semi1",
				newWinner: "s1",
			}),
		).toBe(true)
	})

	it("lets the score change when the winner stays", () => {
		expect(
			canEditBracketResult({
				slots: slotsWith({ matches: semisAndFinal }),
				matchId: "semi1",
				newWinner: "s4",
			}),
		).toBe(true)
	})

	it("lets the final and matches outside the bracket change", () => {
		const slots = slotsWith({ matches: semisAndFinal })

		expect(
			canEditBracketResult({ slots, matchId: "final", newWinner: "s4" }),
		).toBe(true)
		expect(
			canEditBracketResult({ slots, matchId: "group1", newWinner: "s4" }),
		).toBe(true)
	})

	it("refuses a flip whose winner walked over the next round and then played", () => {
		const slots = deriveBracket({
			seeds: ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"],
			matches: [
				played({ id: "r1a", round: 1, slot: 0, winner: "s1", loser: "s8" }),
				played({ id: "r1b", round: 1, slot: 1, winner: "s5", loser: "s4" }),
				played({ id: "r1c", round: 1, slot: 2, winner: "s3", loser: "s6" }),
				played({ id: "r1d", round: 1, slot: 3, winner: "s2", loser: "s7" }),
				played({ id: "r2b", round: 2, slot: 1, winner: "s2", loser: "s3" }),
				played({ id: "final", round: 3, slot: 0, winner: "s1", loser: "s2" }),
			],
			withdrawn: new Set(["s5"]),
		})

		expect(slots[4]).toMatchObject({ winner: "s1", walkover: true })
		expect(
			canEditBracketResult({ slots, matchId: "r1a", newWinner: "s8" }),
		).toBe(false)
	})
})
