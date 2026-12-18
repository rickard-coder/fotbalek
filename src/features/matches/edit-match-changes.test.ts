import { describe, expect, it } from "vitest"
import type { MatchItem } from "@/lib/api-types"
import { toLocalInput } from "../../lib/local-datetime"
import {
	editMatchChanges,
	formSwapsOf,
	listedTournamentId,
} from "./edit-match-changes"

const match = {
	mode: "1v1",
	blue: [{ id: "a", name: "A", role: null }],
	orange: [{ id: "b", name: "B", role: null }],
	scoreBlue: 10,
	scoreOrange: 7,
	playedAt: 1_700_000_000_000,
	durationMs: 600_000,
	tournamentId: null,
	roleSwaps: [],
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
	roleSwaps: [],
}

const doubles = {
	...match,
	mode: "2v2",
	blue: [
		{ id: "a", name: "A", role: "defense" },
		{ id: "b", name: "B", role: "attack" },
	],
	orange: [
		{ id: "c", name: "C", role: "defense" },
		{ id: "d", name: "D", role: "attack" },
	],
	roleSwaps: [{ side: "blue", scoreBlue: 5, scoreOrange: 3 }],
} as unknown as MatchItem

const doublesForm = {
	...untouched,
	mode: "2v2" as const,
	blue: ["a", "b"],
	orange: ["c", "d"],
	roleSwaps: doubles.roleSwaps,
}

const unpositioned = {
	...doubles,
	blue: doubles.blue.map((seat) => ({ ...seat, role: null })),
	orange: doubles.orange.map((seat) => ({ ...seat, role: null })),
	roleSwaps: [],
} as unknown as MatchItem

describe("editMatchChanges", () => {
	it("sends nothing for an untouched form", () => {
		expect(editMatchChanges({ match, form: untouched })).toEqual({})
		expect(editMatchChanges({ match: doubles, form: doublesForm })).toEqual({})
	})

	it("starts from stored swaps cleaned as the server keeps them, and sends none untouched", () => {
		const stored = {
			...doubles,
			roleSwaps: [
				{ side: "orange", scoreBlue: 2, scoreOrange: 1 },
				{ side: "blue", scoreBlue: 5, scoreOrange: 3 },
				{ side: "blue", scoreBlue: 5, scoreOrange: 3 },
				{ side: "blue", scoreBlue: 10, scoreOrange: 7 },
			],
		} as unknown as MatchItem
		const roleSwaps = formSwapsOf(stored)

		expect(roleSwaps).toEqual([
			{ side: "orange", scoreBlue: 2, scoreOrange: 1 },
		])
		expect(
			editMatchChanges({ match: stored, form: { ...doublesForm, roleSwaps } }),
		).toEqual({})
		expect(
			editMatchChanges({
				match: stored,
				form: { ...doublesForm, roleSwaps: [] },
			}),
		).toEqual({ roleSwaps: [] })
	})

	it("sends only the score that changed", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, scoreOrange: 8 } }),
		).toEqual({ scoreOrange: 8 })
	})

	it("sends only the lineup of the side that changed", () => {
		expect(
			editMatchChanges({ match, form: { ...untouched, blue: ["c"] } }),
		).toEqual({ blue: ["c"] })
	})

	it("sends a pair whose positions were swapped", () => {
		expect(
			editMatchChanges({
				match: doubles,
				form: { ...doublesForm, orange: ["d", "c"] },
			}),
		).toEqual({ orange: ["d", "c"] })
	})

	it("sends the mode with the side it resized", () => {
		expect(
			editMatchChanges({
				match: doubles,
				form: { ...doublesForm, mode: "2v1", orange: ["c"] },
			}),
		).toEqual({ mode: "2v1", orange: ["c"] })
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

	it("sends every swap in play order once one changed", () => {
		expect(
			editMatchChanges({
				match: doubles,
				form: {
					...doublesForm,
					roleSwaps: [
						{ side: "orange", scoreBlue: 8, scoreOrange: 6 },
						{ side: "blue", scoreBlue: 5, scoreOrange: 3 },
					],
				},
			}),
		).toEqual({
			roleSwaps: [
				{ side: "blue", scoreBlue: 5, scoreOrange: 3 },
				{ side: "orange", scoreBlue: 8, scoreOrange: 6 },
			],
		})
	})

	it("leaves an old match without positions when only the score changed", () => {
		expect(
			editMatchChanges({
				match: unpositioned,
				form: { ...doublesForm, scoreOrange: 8, roleSwaps: [] },
			}),
		).toEqual({ scoreOrange: 8 })
	})

	it("saves the positions of an old match's pair once it gets a swap", () => {
		const roleSwaps = [
			{ side: "orange" as const, scoreBlue: 5, scoreOrange: 3 },
		]
		expect(
			editMatchChanges({
				match: unpositioned,
				form: { ...doublesForm, roleSwaps },
			}),
		).toEqual({ orange: ["c", "d"], roleSwaps })
	})
})

describe("listedTournamentId", () => {
	const listed = [{ id: "t-open" }]

	it("keeps a tournament that is listed, and none", () => {
		expect(listedTournamentId({ id: "t-open", listed })).toBe("t-open")
		expect(listedTournamentId({ id: null, listed })).toBeNull()
	})

	it("shows a deleted tournament's match in none", () => {
		expect(listedTournamentId({ id: "t-deleted", listed })).toBeNull()
	})

	it("keeps the id until the list has loaded", () => {
		expect(listedTournamentId({ id: "t-open", listed: undefined })).toBe(
			"t-open",
		)
	})
})
