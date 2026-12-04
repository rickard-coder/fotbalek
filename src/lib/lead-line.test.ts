import { describe, expect, it } from "vitest"
import { leadLine } from "./lead-line"

describe("leadLine", () => {
	it("says who leads and how many goals remain", () => {
		expect(leadLine({ scoreBlue: 7, scoreOrange: 5 })).toEqual({
			lead: "Vedou Modří o 2",
			remaining: "Do konce: Modrým 3 góly, Oranžovým 5 gólů",
		})
	})

	it("says a tie is level", () => {
		expect(leadLine({ scoreBlue: 9, scoreOrange: 9 }).lead).toBe("Vyrovnáno")
		expect(leadLine({ scoreBlue: 9, scoreOrange: 9 }).remaining).toBe(
			"Do konce: Modrým 1 gól, Oranžovým 1 gól",
		)
	})

	it("names orange when it leads", () => {
		expect(leadLine({ scoreBlue: 0, scoreOrange: 1 }).lead).toBe(
			"Vedou Oranžoví o 1",
		)
	})
})
