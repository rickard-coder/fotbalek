import { describe, expect, it } from "vitest"
import { cleanName, nameKey } from "./name-key"

describe("nameKey", () => {
	it("ignores surrounding spaces and letter case", () => {
		expect(nameKey(" Kuba ")).toBe(nameKey("kuba"))
	})

	it("keeps diacritics apart", () => {
		expect(nameKey("Kuba")).not.toBe(nameKey("Kubá"))
	})

	it("matches a decomposed accent to the composed one", () => {
		expect(nameKey("Kubá")).toBe(nameKey("Kubá"))
	})
})

describe("cleanName", () => {
	it("trims and collapses inner spaces", () => {
		expect(cleanName("  Jakub   Marek ")).toBe("Jakub Marek")
	})

	it("composes a decomposed accent", () => {
		expect(cleanName("Kubá")).toBe("Kubá")
	})
})
