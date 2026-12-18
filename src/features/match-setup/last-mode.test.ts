import { describe, expect, it } from "vitest"
import { parseLastMode } from "./last-mode"

describe("parseLastMode", () => {
	it("keeps the mode played last", () => {
		expect(parseLastMode("2v2")).toBe("2v2")
		expect(parseLastMode("2v1")).toBe("2v1")
	})

	it("opens on 1 na 1 before the first match", () => {
		expect(parseLastMode(null)).toBe("1v1")
		expect(parseLastMode("xyz")).toBe("1v1")
	})
})
