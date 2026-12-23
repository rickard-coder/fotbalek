import { describe, expect, it } from "vitest"
import { groupByDay } from "./group-by-day"

const NOW = Date.UTC(2026, 11, 4, 12)
const HOUR = 3_600_000

describe("groupByDay", () => {
	it("groups consecutive items of the same Prague day", () => {
		const items = [
			{ id: "a", at: NOW - HOUR },
			{ id: "b", at: NOW - 2 * HOUR },
			{ id: "c", at: NOW - 24 * HOUR },
		]
		const groups = groupByDay({ items, tsOf: (item) => item.at, now: NOW })
		expect(groups.map((group) => group.label)).toEqual(["Today", "Yesterday"])
		expect(groups[0].items.map((item) => item.id)).toEqual(["a", "b"])
	})

	it("returns no groups for no items", () => {
		expect(groupByDay({ items: [], tsOf: () => 0, now: NOW })).toEqual([])
	})
})
