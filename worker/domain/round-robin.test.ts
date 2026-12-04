import { describe, expect, it } from "vitest"
import { pairings } from "./round-robin"

type DistinctPairsParams = { pairs: [string, string][] }

const distinctPairs = ({ pairs }: DistinctPairsParams) =>
	new Set(pairs.map((pair) => pair.toSorted().join("-")))

describe("pairings", () => {
	it("pairs 4 entrants into 6 unique matches", () => {
		const pairs = pairings({ entrantIds: ["a", "b", "c", "d"] })

		expect(pairs).toHaveLength(6)
		expect(distinctPairs({ pairs }).size).toBe(6)
	})

	it("pairs 5 entrants into 10 unique matches, nobody against themselves", () => {
		const pairs = pairings({ entrantIds: ["a", "b", "c", "d", "e"] })

		expect(pairs).toHaveLength(10)
		expect(distinctPairs({ pairs }).size).toBe(10)
		expect(pairs.every(([blue, orange]) => blue !== orange)).toBe(true)
	})

	it("lists the circle method's rounds in a stable order", () => {
		expect(pairings({ entrantIds: ["a", "b", "c", "d"] })).toEqual([
			["a", "d"],
			["b", "c"],
			["a", "c"],
			["d", "b"],
			["a", "b"],
			["c", "d"],
		])
	})

	it("has nothing to pair below 2 entrants", () => {
		expect(pairings({ entrantIds: ["a"] })).toEqual([])
	})
})
