import { describe, expect, it } from "vitest"
import { durationLabel } from "./duration-label"

describe("durationLabel", () => {
	it("shows <1 min under a minute and rounded minutes otherwise", () => {
		expect(durationLabel(30_000)).toBe("<1 min")
		expect(durationLabel(360_000)).toBe("6 min")
	})
})
