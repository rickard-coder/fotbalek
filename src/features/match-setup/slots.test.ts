import { describe, expect, it } from "vitest"
import { chosenIds, resizeSlots, shuffleSeats } from "./slots"

const seat = (id: string) => ({ id, name: id.toUpperCase() })

describe("shuffleSeats", () => {
	it("moves every chosen player to another slot but keeps all of them", () => {
		const result = shuffleSeats({
			blue: [seat("a"), seat("b")],
			orange: [seat("c"), seat("d")],
			random: () => 0,
		})
		expect(chosenIds(result.blue, result.orange).sort()).toEqual([
			"a",
			"b",
			"c",
			"d",
		])
		expect(result.blue).not.toEqual([seat("a"), seat("b")])
	})

	it("keeps empty slots where they were", () => {
		const result = shuffleSeats({
			blue: [seat("a"), null],
			orange: [seat("c"), seat("d")],
			random: () => 0,
		})
		expect(result.blue[1]).toBeNull()
		expect(chosenIds(result.blue, result.orange).sort()).toEqual([
			"a",
			"c",
			"d",
		])
	})
})

describe("resizeSlots", () => {
	it("truncates and pads with empty slots", () => {
		expect(resizeSlots({ slots: [seat("a"), seat("b")], size: 1 })).toEqual([
			seat("a"),
		])
		expect(resizeSlots({ slots: [seat("a")], size: 2 })).toEqual([
			seat("a"),
			null,
		])
	})
})
