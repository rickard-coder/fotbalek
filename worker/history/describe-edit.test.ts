import { describe, expect, it } from "vitest"
import { describeEdit } from "./describe-edit"

const match = {
	scoreBlue: 10,
	scoreOrange: 3,
	playedAt: Date.UTC(2026, 11, 18, 16, 7),
	durationMs: 360_000,
	tournamentId: null,
	roleSwaps: [],
	blue: ["petr", "adam"],
	orange: ["eva"],
}
const edit = (after: Partial<Parameters<typeof describeEdit>[0]["after"]>) =>
	describeEdit({ before: match, after: { ...match, ...after } })

describe("describeEdit", () => {
	it("shows the old and the new score, time and length", () => {
		expect(edit({ scoreOrange: 1 })).toBe(" (10:3 → 10:1)")
		expect(edit({ durationMs: null })).toBe(" (6 min → no length)")
		expect(edit({ playedAt: Date.UTC(2026, 11, 19, 8) })).toBe(
			" (18 Dec 2026, 17:07 → 19 Dec 2026, 9:00)",
		)
	})

	it("tells another lineup from the same players in other positions", () => {
		expect(edit({ orange: ["jana"] })).toBe(" (new lineup)")
		expect(edit({ blue: ["adam", "petr"] })).toBe(" (new positions)")
	})

	it("lists every change, and nothing when nothing changed", () => {
		expect(
			edit({
				scoreOrange: 1,
				tournamentId: "cup",
				roleSwaps: [{ side: "blue", scoreBlue: 2, scoreOrange: 1 }],
			}),
		).toBe(" (10:3 → 10:1, position swaps, tournament)")
		expect(edit({})).toBe("")
	})
})
