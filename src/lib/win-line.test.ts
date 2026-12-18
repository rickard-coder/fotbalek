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
		).toBe("Vyhráli Tereza & Ondra 10:7")
	})

	it("names the orange team and puts the winning score first", () => {
		expect(
			winLine({
				blue: ["Tereza Nováková"],
				orange: ["Filip Černý"],
				scoreBlue: 4,
				scoreOrange: 10,
			}),
		).toBe("Vyhráli Filip 10:4")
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
		).toBe("Vyhráli Honza N. & Eva 10:5")
	})
})
