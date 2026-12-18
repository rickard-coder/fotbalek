import { expect, it } from "vitest"
import { shortNames } from "./short-names"

it("shortens every name to its first word", () => {
	expect(shortNames(["Tereza Nováková", "Ondra Svoboda", "Eva"])).toEqual([
		"Tereza",
		"Ondra",
		"Eva",
	])
})

it("adds the surname's initial where a first name repeats", () => {
	expect(shortNames(["Honza Novák", "Honza Martinek", "Eva"])).toEqual([
		"Honza N.",
		"Honza M.",
		"Eva",
	])
})

it("keeps a one-word name whole next to a namesake", () => {
	expect(shortNames(["Honza", "Honza Novák"])).toEqual(["Honza", "Honza N."])
})

it("falls back to full names when the initials match too", () => {
	expect(shortNames(["Honza Novák", "Honza Nový", "Eva"])).toEqual([
		"Honza Novák",
		"Honza Nový",
		"Eva",
	])
})

it("handles an empty list", () => {
	expect(shortNames([])).toEqual([])
})
