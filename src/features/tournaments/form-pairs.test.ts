import { describe, expect, it } from "vitest"
import { formPairs, leavePair, shuffle, takePlace } from "./form-pairs"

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

describe("leavePair", () => {
	it("leaves the partner alone and the other pairs as they are", () => {
		const places = leavePair({ places: ["a", "b", "c", "d"], item: "a" })
		expect(formPairs({ items: places })).toEqual([
			[null, "b"],
			["c", "d"],
		])
	})

	it("drops a pair nobody is left in", () => {
		expect(leavePair({ places: ["a", null, "c", "d"], item: "a" })).toEqual([
			"c",
			"d",
		])
		expect(leavePair({ places: ["a", "b", "c"], item: "c" })).toEqual([
			"a",
			"b",
		])
	})
})

describe("takePlace", () => {
	it("fills the first empty place", () => {
		expect(
			takePlace({ places: ["a", null, "c", "d", null, "f"], item: "x" }),
		).toEqual(["a", "x", "c", "d", null, "f"])
	})

	it("goes to the end when every place is taken", () => {
		expect(takePlace({ places: ["a", "b", "c"], item: "x" })).toEqual([
			"a",
			"b",
			"c",
			"x",
		])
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
