import { expect, it } from "vitest"
import { lastMatchesLabel } from "./last-matches"

it("leaves the number out for a single match", () => {
	expect(lastMatchesLabel(1)).toBe("last match")
	expect(lastMatchesLabel(2)).toBe("last 2 matches")
	expect(lastMatchesLabel(20)).toBe("last 20 matches")
})
