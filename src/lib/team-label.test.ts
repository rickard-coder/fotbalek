import { describe, expect, it } from "vitest"
import { teamLabel } from "./team-label"

describe("teamLabel", () => {
	it("uses first names for a pair", () => {
		expect(teamLabel(["Tereza Nováková", "Ondra Svoboda"])).toBe(
			"Tereza & Ondra",
		)
	})

	it("keeps the full name of a single player", () => {
		expect(teamLabel(["Klára Dvořáková"])).toBe("Klára Dvořáková")
	})
})
