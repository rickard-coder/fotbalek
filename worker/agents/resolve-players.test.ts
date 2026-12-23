import { describe, expect, it } from "vitest"
import { ToolRefusal } from "./agent-api"
import { findPlayer } from "./resolve-players"

const players = [
	{ id: "p1", name: "Jan Novák" },
	{ id: "p2", name: "Jan Dvořák" },
	{ id: "p3", name: "Eva" },
	{ id: "p4", name: "Eva Malá" },
	{ id: "p5", name: "Zdeněk" },
	{ id: "p6", name: "Dana" },
	{ id: "p7", name: "Dáňa" },
	// A name that is somebody else's id.
	{ id: "p8", name: "p1" },
]

const refusalOf = (ref: string) => {
	try {
		return findPlayer({ players, ref })
	} catch (error) {
		if (error instanceof ToolRefusal) return error.message
		throw error
	}
}

describe("findPlayer", () => {
	it.each([
		["an id, before a player of that name", "p1", "p1"],
		["a full name in any case and spacing", "  jan   NOVÁK ", "p1"],
		["a full name another name also contains", "eva", "p3"],
		["a name typed without diacritics", "zdenek", "p5"],
		["diacritics nobody has", "Zdéněk", "p5"],
		["the exact name before one that differs in diacritics", "Dáňa", "p7"],
		["a surname only one player has", "Dvorak", "p2"],
		["a word of a longer name", "malá", "p4"],
	])("finds a player by %s", (_, ref, id) => {
		expect(findPlayer({ players, ref }).id).toBe(id)
	})

	it("asks which one when a word fits more players", () => {
		expect(refusalOf("Jan")).toBe(
			'"Jan" fits more than one player: Jan Novák (p1), Jan Dvořák (p2). Ask which one is meant.',
		)
	})

	it("asks which one when names differ only in diacritics", () => {
		expect(refusalOf("Daňa")).toBe(
			'"Daňa" fits more than one player: Dana (p6), Dáňa (p7). Ask which one is meant.',
		)
	})

	it.each(["Petr", "Nov", "P1x", " "])(
		"finds nobody for %j and lists who there is",
		(ref) => {
			expect(refusalOf(ref)).toBe(
				`No player called "${ref}". Players: ${players.map(({ id, name }) => `${name} (${id})`).join(", ")}`,
			)
		},
	)
})
