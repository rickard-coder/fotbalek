import { describe, expect, it } from "vitest"
import type { MatchItem } from "@/lib/api-types"
import { toLocalInput } from "../../lib/local-datetime"
import { editMatchChanges } from "./edit-match-changes"

const match = {
	mode: "1v1",
	blue: [{ id: "a", name: "A" }],
	orange: [{ id: "b", name: "B" }],
	scoreBlue: 10,
	scoreOrange: 7,
	playedAt: 1_700_000_000_000,
	durationMs: 600_000,
	tournamentId: null,
} as unknown as MatchItem

const untouched = {
	mode: "1v1" as const,
	blue: ["a"],
	orange: ["b"],
	scoreBlue: 10,
	scoreOrange: 7,
	playedAt: toLocalInput(1_700_000_000_000),
	minutes: "10",
	tournamentId: null,
}

describe("editMatchChanges", () => {
	it("sends nothing for an untouched form", () => {
		expect(editMatchChanges({ match, form: untouched })).toEqual({})
	})

	it("sends only the score that changed", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, scoreOrange: 8 } }),
		).toEqual({ scoreOrange: 8 })
	})

	it("sends both lineups when one side changed", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, blue: ["c"] } }),
		).toEqual({ blue: ["c"], orange: ["b"] })
	})

	it("clears the duration when the field is emptied", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, minutes: "" } }),
		).toEqual({ durationMinutes: null })
	})

	it("sends a tournament change, including leaving one", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, tournamentId: "t" } }),
		).toEqual({ tournamentId: "t" })
	})
})
