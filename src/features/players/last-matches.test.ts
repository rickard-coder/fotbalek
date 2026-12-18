import { expect, it } from "vitest"
import { lastMatchesLabel } from "./last-matches"

it("declines the adjective with the count", () => {
	expect(lastMatchesLabel(1)).toBe("poslední zápas")
	expect(lastMatchesLabel(2)).toBe("poslední 2 zápasy")
	expect(lastMatchesLabel(4)).toBe("poslední 4 zápasy")
	expect(lastMatchesLabel(5)).toBe("posledních 5 zápasů")
	expect(lastMatchesLabel(20)).toBe("posledních 20 zápasů")
})
