import { describe, expect, it } from "vitest"
import { formPairs, shuffle } from "./form-pairs"

describe("formPairs", () => {
	it("pairs players in the order they were picked", () => {
		expect(formPairs({ items: ["a", "b", "c", "d"] })).toEqual([
			["a", "b"],
			["c", "d"],
		])
	})

	it("leaves the last player alone when the count is odd", () => {
		expect(formPairs({ items: ["a", "b", "c"] })).toEqual([["a", "b"], ["c"]])
	})

	it("gives no pairs for no players", () => {
		expect(formPairs({ items: [] })).toEqual([])
	})
})

describe("shuffle", () => {
	it("keeps every item and leaves the input untouched", () => {
		const items = ["a", "b", "c", "d", "e"]
		const shuffled = shuffle({ items, random: () => 0.3 })
		expect(shuffled.toSorted()).toEqual(items)
		expect(items).toEqual(["a", "b", "c", "d", "e"])
	})

	it("is decided by the random source", () => {
		expect(shuffle({ items: ["a", "b", "c"], random: () => 0 })).toEqual([
			"b",
			"c",
			"a",
		])
	})
})
