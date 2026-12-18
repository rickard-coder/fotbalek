import { describe, expect, it } from "vitest"
import { fromLocalInput } from "../../lib/local-datetime"
import { pickedPlayedAt } from "./picked-played-at"

describe("pickedPlayedAt", () => {
	it("sends no date the user did not pick, so the server logs its own now", () => {
		expect(pickedPlayedAt(null)).toEqual({})
	})

	it("sends a picked date as it reads on the phone", () => {
		expect(pickedPlayedAt("2026-12-17T21:30")).toEqual({
			playedAt: fromLocalInput("2026-12-17T21:30"),
		})
	})
})
