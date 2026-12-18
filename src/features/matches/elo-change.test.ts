import { describe, expect, it } from "vitest"
import { eloChangeLabel, eloChangeTone } from "./elo-change"

describe("eloChangeLabel", () => {
	it("signs a gain with a plus and a loss with a true minus", () => {
		expect(eloChangeLabel(16)).toBe("+16")
		expect(eloChangeLabel(-16)).toBe("−16")
	})

	it("shows no change as ±0", () => {
		expect(eloChangeLabel(0)).toBe("±0")
		expect(eloChangeLabel(-0)).toBe("±0")
	})
})

describe("eloChangeTone", () => {
	it("is green for a gain, red for a loss and muted for none, in both themes", () => {
		expect(eloChangeTone(3)).toBe("text-green-700 dark:text-green-400")
		expect(eloChangeTone(-3)).toBe("text-red-700 dark:text-red-400")
		expect(eloChangeTone(0)).toBe("text-muted-foreground")
	})
})
