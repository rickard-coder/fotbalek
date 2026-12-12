import { describe, expect, it } from "vitest"
import {
	chosenIds,
	grownSide,
	hasPositions,
	resizeSlots,
	seatCount,
	shuffleSeats,
	slotsForMode,
	swapPositions,
} from "./slots"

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

describe("slotsForMode", () => {
	it("puts the pair on blue when switching to 2 na 1", () => {
		expect(
			slotsForMode({
				mode: "2v1",
				blue: [seat("a"), seat("b")],
				orange: [seat("c"), seat("d")],
			}),
		).toEqual({ blue: [seat("a"), seat("b")], orange: [seat("c")] })
	})

	it("keeps a 2 na 1 whose pair is orange", () => {
		expect(
			slotsForMode({
				mode: "2v1",
				blue: [seat("a")],
				orange: [seat("b"), seat("c")],
			}),
		).toEqual({ blue: [seat("a")], orange: [seat("b"), seat("c")] })
	})

	it("grows a 1 na 1 into 2 na 1 with an empty blue slot", () => {
		expect(
			slotsForMode({ mode: "2v1", blue: [seat("a")], orange: [seat("b")] }),
		).toEqual({ blue: [seat("a"), null], orange: [seat("b")] })
	})

	it("keeps every player when a 2 na 1 goes to 2 na 2 and back", () => {
		const doubles = slotsForMode({
			mode: "2v2",
			blue: [seat("a")],
			orange: [seat("b"), seat("c")],
		})

		expect(slotsForMode({ mode: "2v1", ...doubles })).toEqual({
			blue: [seat("a")],
			orange: [seat("b"), seat("c")],
		})
	})

	it("keeps a player whose side has an empty first slot", () => {
		expect(
			slotsForMode({
				mode: "2v1",
				blue: [seat("a"), seat("b")],
				orange: [null, seat("c")],
			}),
		).toEqual({ blue: [seat("a"), seat("b")], orange: [seat("c")] })
		expect(
			slotsForMode({
				mode: "2v1",
				blue: [null, seat("a")],
				orange: [seat("b"), seat("c")],
			}),
		).toEqual({ blue: [seat("a")], orange: [seat("b"), seat("c")] })
	})

	it("grows a 2 na 1 into 2 na 2", () => {
		expect(
			slotsForMode({
				mode: "2v2",
				blue: [seat("a")],
				orange: [seat("b"), seat("c")],
			}),
		).toEqual({ blue: [seat("a"), null], orange: [seat("b"), seat("c")] })
	})
})

describe("seatCount", () => {
	it("counts three seats in 2 na 1", () => {
		expect(seatCount("1v1")).toBe(2)
		expect(seatCount("2v2")).toBe(4)
		expect(seatCount("2v1")).toBe(3)
	})
})

describe("grownSide", () => {
	it("names orange when only orange got a new slot", () => {
		expect(
			grownSide({
				before: { blue: [seat("a"), seat("b")], orange: [seat("c")] },
				after: { blue: [seat("a"), seat("b")], orange: [seat("c"), null] },
			}),
		).toBe("orange")
	})

	it("names blue first when both sides got a new slot", () => {
		expect(
			grownSide({
				before: { blue: [seat("a")], orange: [seat("b")] },
				after: { blue: [seat("a"), null], orange: [seat("b"), null] },
			}),
		).toBe("blue")
	})

	it("names no side when none grew", () => {
		expect(
			grownSide({
				before: {
					blue: [seat("a"), seat("b")],
					orange: [seat("c"), seat("d")],
				},
				after: { blue: [seat("a"), seat("b")], orange: [seat("c")] },
			}),
		).toBeNull()
	})
})

describe("hasPositions", () => {
	it("gives positions only to a side of two slots", () => {
		expect(hasPositions([seat("a"), null])).toBe(true)
		expect(hasPositions([seat("a")])).toBe(false)
	})
})

describe("swapPositions", () => {
	it("swaps a pair, an empty slot included", () => {
		expect(swapPositions([seat("a"), seat("b")])).toEqual([
			seat("b"),
			seat("a"),
		])
		expect(swapPositions([seat("a"), null])).toEqual([null, seat("a")])
	})
})
