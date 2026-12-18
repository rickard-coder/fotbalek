import { expect, it } from "vitest"
import { entrantLabel } from "./entrant-label"

it("names a lone player in full", () => {
	expect(
		entrantLabel({ names: ["Honza Novák"], among: ["Eva Malá", "Petr"] }),
	).toBe("Honza Novák")
})

it("names a pair by first names", () => {
	expect(
		entrantLabel({
			names: ["Tereza Nováková", "Ondra Svoboda"],
			among: ["Tereza Nováková", "Ondra Svoboda", "Filip Černý"],
		}),
	).toBe("Tereza & Ondra")
})

it("tells a pair's player apart from a namesake elsewhere in the tournament", () => {
	expect(
		entrantLabel({
			names: ["Honza Novák", "Eva Malá"],
			among: ["Honza Martinek", "Petr Dvořák"],
		}),
	).toBe("Honza N. & Eva")
})

it("tells apart two namesakes in one pair", () => {
	expect(
		entrantLabel({ names: ["Honza Novák", "Honza Martinek"], among: [] }),
	).toBe("Honza N. & Honza M.")
})
