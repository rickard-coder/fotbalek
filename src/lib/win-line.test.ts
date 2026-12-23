import { describe, expect, it } from "vitest"
import { winLine } from "./win-line"

describe("winLine", () => {
	it("names the blue team when it has more goals", () => {
		expect(
			winLine({
				blue: ["Tereza Nováková", "Ondra Svoboda"],
				orange: ["Filip Černý", "Adam Horák"],
				scoreBlue: 10,
				scoreOrange: 7,
			}),
		).toBe("Tereza & Ondra won 10:7")
	})

	it("names the orange team and puts the winning score first", () => {
		expect(
			winLine({
				blue: ["Tereza Nováková"],
				orange: ["Filip Černý"],
				scoreBlue: 4,
				scoreOrange: 10,
			}),
		).toBe("Filip won 10:4")
	})
})

describe("winLine with namesakes", () => {
	it("tells apart players who share a first name across the match", () => {
		expect(
			winLine({
				blue: ["Honza Novák", "Eva Malá"],
				orange: ["Honza Martinek", "Petr Dvořák"],
				scoreBlue: 10,
				scoreOrange: 5,
			}),
		).toBe("Honza N. & Eva won 10:5")
	})
})
