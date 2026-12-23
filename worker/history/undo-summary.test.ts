import { expect, it } from "vitest"
import { undoSummary } from "./undo-summary"

const chain = (summary: string) => {
	const once = undoSummary(summary)
	const twice = undoSummary(once)
	return [once, twice, undoSummary(twice)]
}

it("says a deleted thing is back, and gone again", () => {
	expect(chain("Deleted match Petr 10:3 Eva")).toEqual([
		"Restored match Petr 10:3 Eva",
		"Deleted match Petr 10:3 Eva",
		"Restored match Petr 10:3 Eva",
	])
})

it("takes turns between undone and done again", () => {
	expect(chain("Recorded match Petr 10:3 Eva")).toEqual([
		"Undone: Recorded match Petr 10:3 Eva",
		"Redone: Recorded match Petr 10:3 Eva",
		"Undone: Recorded match Petr 10:3 Eva",
	])
})
