import { describe, expect, it } from "vitest"
import { MATCH_MODES, modeLabel } from "./modes"

describe("modeLabel", () => {
	it("names every match mode", () => {
		expect(MATCH_MODES.map(modeLabel)).toEqual(["1 na 1", "2 na 2", "2 na 1"])
	})
})
