import { describe, expect, it } from "vitest"
import { seedsOfBracket, swapSeeds } from "./bracket-seeds"

describe("seedsOfBracket", () => {
	it("reads seed order back from a four-entrant first round", () => {
		expect(
			seedsOfBracket({
				firstRound: [
					{ a: "s1", b: "s4" },
					{ a: "s2", b: "s3" },
				],
			}),
		).toEqual(["s1", "s2", "s3", "s4"])
	})

	it("skips the byes of a three-entrant bracket", () => {
		expect(
			seedsOfBracket({
				firstRound: [
					{ a: "s1", b: null },
					{ a: "s2", b: "s3" },
				],
			}),
		).toEqual(["s1", "s2", "s3"])
	})

	it("reads an eight-slot bracket", () => {
		const firstRound = [
			{ a: "s1", b: "s8" },
			{ a: "s4", b: "s5" },
			{ a: "s3", b: "s6" },
			{ a: "s2", b: "s7" },
		]
		expect(seedsOfBracket({ firstRound }).join()).toBe(
			"s1,s2,s3,s4,s5,s6,s7,s8",
		)
	})
})

describe("swapSeeds", () => {
	it("exchanges two entrants and keeps the rest", () => {
		expect(
			swapSeeds({ seeds: ["a", "b", "c", "d"], first: "a", second: "d" }),
		).toEqual(["d", "b", "c", "a"])
	})
})
