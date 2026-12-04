import { describe, expect, it } from "vitest"
import { filterPlayers, hasPlayerNamed } from "./name-filter"

const players = [{ name: "Tereza Nováková" }, { name: "Filip Černý" }]

describe("filterPlayers", () => {
	it("matches regardless of case and diacritics", () => {
		expect(filterPlayers({ players, typed: "cerny" })).toEqual([players[1]])
		expect(filterPlayers({ players, typed: "TEREZ" })).toEqual([players[0]])
	})

	it("returns everyone for an empty query", () => {
		expect(filterPlayers({ players, typed: "  " })).toEqual(players)
	})
})

describe("hasPlayerNamed", () => {
	it("compares whole names loosely", () => {
		expect(hasPlayerNamed({ players, typed: "filip cerny" })).toBe(true)
		expect(hasPlayerNamed({ players, typed: "Filip" })).toBe(false)
	})
})
