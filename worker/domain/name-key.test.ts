import { describe, expect, it } from "vitest"
import { cleanName, lookAlikeKey, nameKey } from "./name-key"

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

	it("drops zero-width, bidi and control characters", () => {
		expect(cleanName("Eva\u{200B}")).toBe("Eva")
		expect(cleanName("\u{202E}avE")).toBe("avE")
		expect(cleanName("Eva\u{0}")).toBe("Eva")
		expect(cleanName("\u{FEFF}Eva\u{AD}\u{2066}")).toBe("Eva")
		expect(cleanName("Eva \u{200B} Nová")).toBe("Eva Nová")
	})

	it("turns line breaks and tabs into one space", () => {
		expect(cleanName("Eva\n\tNová")).toBe("Eva Nová")
	})

	it("drops a joiner that does not join two emoji", () => {
		expect(cleanName("Eva\u{200D}")).toBe("Eva")
		expect(cleanName("E\u{200D}va")).toBe("Eva")
		expect(cleanName("\u{1F37A}\u{200D}Eva")).toBe("\u{1F37A}Eva")
	})

	it("keeps emoji names byte for byte", () => {
		for (const name of [
			"Transhonza \u{1FAC3}\u{1F468}\u{200D}\u{1F37C}",
			"Majsneros \u{1F377}\u{1F943}",
			"Kuba \u{1F468}\u{1F3FD}\u{200D}\u{1F4BB}",
			"Hořící \u{2764}\u{FE0F}\u{200D}\u{1F525}",
			"Duha \u{1F3F3}\u{FE0F}\u{200D}\u{1F308}",
			"Rodina \u{1F468}\u{200D}\u{1F469}\u{200D}\u{1F467}\u{200D}\u{1F466}",
			"Skot \u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}",
			"Pravák \u{1F44D}\u{1F3FF}",
		]) {
			expect(cleanName(name)).toBe(name)
		}
	})

	it("composes a decomposed accent", () => {
		expect(cleanName("Kubá")).toBe("Kubá")
	})
})

describe("lookAlikeKey", () => {
	it("folds fullwidth letters and letter case", () => {
		expect(lookAlikeKey("\u{FF25}\u{FF56}\u{FF41}")).toBe(lookAlikeKey("Eva"))
		expect(lookAlikeKey("EVA")).toBe(lookAlikeKey("eva"))
	})

	it("ignores invisible characters left in a stored name", () => {
		expect(lookAlikeKey("Eva\u{200B}")).toBe(lookAlikeKey("Eva"))
		expect(lookAlikeKey("Eva\u{0}")).toBe(lookAlikeKey("Eva"))
		expect(lookAlikeKey("Eva \u{200B} Nová")).toBe(lookAlikeKey("Eva Nová"))
	})

	it("keeps diacritics apart", () => {
		expect(lookAlikeKey("Tereza")).not.toBe(lookAlikeKey("Terezá"))
	})
})
