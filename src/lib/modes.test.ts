import { describe, expect, it } from "vitest"
import { MATCH_MODES, modeLabel } from "./modes"

describe("modeLabel", () => {
	it("names every match mode", () => {
		expect(MATCH_MODES.map(modeLabel)).toEqual(["1v1", "2v2", "2v1"])
	})
})
