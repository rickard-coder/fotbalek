import { describe, expect, it } from "vitest"
import { fromLocalInput, toLocalInput } from "./local-datetime"

describe("local datetime input", () => {
	it("round-trips to the minute", () => {
		const ms = new Date(2026, 11, 4, 9, 41, 30).getTime()
		expect(toLocalInput(ms)).toBe("2026-12-04T09:41")
		expect(fromLocalInput(toLocalInput(ms))).toBe(
			new Date(2026, 11, 4, 9, 41).getTime(),
		)
	})
})
