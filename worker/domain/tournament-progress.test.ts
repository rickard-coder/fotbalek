import { describe, expect, it } from "vitest"
import { type ProgressMatch, tournamentProgress } from "./tournament-progress"

const entrants = ["a", "b", "c", "d"].map((id, index) => ({
	id,
	label: id.toUpperCase(),
	seed: index + 1,
	removedAt: null,
	withdrawnAt: null,
}))

type PlayedParams = Partial<ProgressMatch> & { blue: string; orange: string }

const played = ({ blue, orange, ...rest }: PlayedParams) =>
	({
		id: `${blue}-${orange}`,
		status: "finished",
		stage: "group",
		bracketRound: null,
		bracketSlot: null,
		blueEntrantId: blue,
		orangeEntrantId: orange,
		scoreBlue: 10,
		scoreOrange: 5,
		...rest,
	}) satisfies ProgressMatch

const semifinal = (slot: number) =>
	({ stage: "bracket", bracketRound: 1, bracketSlot: slot }) as const

describe("pending pairings", () => {
	it("point to the match that is being played or waits paused", () => {
		const { pending } = tournamentProgress({
			format: "knockout",
			bracketOrder: null,
			entrants,
			matches: [
				played({
					id: "running",
					blue: "a",
					orange: "d",
					status: "live",
					...semifinal(0),
				}),
				played({
					id: "waiting",
					blue: "c",
					orange: "b",
					status: "paused",
					...semifinal(1),
				}),
			],
		})

		expect(pending.map(({ unfinished }) => unfinished)).toEqual([
			{ id: "running", paused: false },
			{ id: "waiting", paused: true },
		])
	})

	it("have no match before one starts", () => {
		const { pending } = tournamentProgress({
			format: "round_robin",
			bracketOrder: null,
			entrants: entrants.slice(0, 3),
			matches: [
				played({ id: "running", blue: "b", orange: "a", status: "live" }),
			],
		})

		expect(
			pending.map(({ blueEntrantId, orangeEntrantId, unfinished }) => [
				[blueEntrantId, orangeEntrantId].toSorted().join(),
				unfinished?.id ?? null,
			]),
		).toEqual(
			expect.arrayContaining([
				["a,b", "running"],
				["a,c", null],
				["b,c", null],
			]),
		)
	})
})

describe("winner", () => {
	it("is the first of a finished round robin", () => {
		const progress = (matches: ProgressMatch[]) =>
			tournamentProgress({
				format: "round_robin",
				bracketOrder: null,
				entrants: entrants.slice(0, 2),
				matches,
			})

		expect(progress([]).winner).toBeNull()
		expect(progress([played({ blue: "a", orange: "b" })]).winner).toBe("a")
	})

	it("is nobody when the first two of a round robin are level", () => {
		const { finished, winner } = tournamentProgress({
			format: "round_robin",
			bracketOrder: null,
			entrants: entrants.slice(0, 3),
			matches: [
				played({ blue: "a", orange: "b" }),
				played({ blue: "b", orange: "c" }),
				played({ blue: "c", orange: "a" }),
			],
		})

		expect(finished).toBe(true)
		expect(winner).toBeNull()
	})

	it("is whoever won the final, not the first of the group", () => {
		const group = [
			["a", "b"],
			["a", "c"],
			["b", "c"],
		].map(([blue, orange]) => played({ blue: blue!, orange: orange! }))
		const semi = played({
			id: "semi",
			blue: "b",
			orange: "c",
			...semifinal(1),
		})
		const final = played({
			id: "final",
			blue: "b",
			orange: "a",
			stage: "bracket",
			bracketRound: 2,
			bracketSlot: 0,
		})
		const progress = (matches: ProgressMatch[]) =>
			tournamentProgress({
				format: "group_knockout",
				bracketOrder: null,
				entrants: entrants.slice(0, 3),
				matches,
			})

		expect(progress([...group, semi]).winner).toBeNull()
		expect(progress([...group, semi, final]).winner).toBe("b")
	})
})
