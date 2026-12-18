import { expect, it } from "vitest"
import { initialsOf } from "./initials"

it("takes the first letters of the first two words", () => {
	expect(initialsOf("Tereza Nováková")).toBe("TN")
	expect(initialsOf("Jan Petr Novák")).toBe("JP")
})

it("takes the first two letters of a single word", () => {
	expect(initialsOf("Kuba")).toBe("KU")
	expect(initialsOf("J")).toBe("J")
})

it("upper-cases Czech letters", () => {
	expect(initialsOf("šárka čermáková")).toBe("ŠČ")
	expect(initialsOf("ťuk")).toBe("ŤU")
})

it("keeps an emoji whole instead of splitting it", () => {
	expect(initialsOf("Transhonza 🫃👨‍🍼")).toBe("T🫃")
	expect(initialsOf("🍺")).toBe("🍺")
})
