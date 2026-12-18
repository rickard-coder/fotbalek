import { expect, it } from "vitest"
import { matchSummary } from "./match-summary"

it("names both sides, telling namesakes apart", () => {
	expect(
		matchSummary({
			blue: ["Honza Novák"],
			orange: ["Honza Martinek"],
			scoreBlue: 10,
			scoreOrange: 8,
		}),
	).toBe("Honza N. 10:8 Honza M.")
})
