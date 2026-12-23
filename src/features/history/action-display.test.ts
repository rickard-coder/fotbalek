import { Plus, Trophy, Undo2, User } from "lucide-react"
import { describe, expect, it } from "vitest"
import { actionIcon, undoLabel } from "./action-display"

describe("undoLabel", () => {
	it("says Restore for deletes and cancels, Split for merges, Undo otherwise", () => {
		expect(undoLabel("delete")).toBe("Restore")
		expect(undoLabel("cancel")).toBe("Restore")
		expect(undoLabel("merge")).toBe("Split")
		expect(undoLabel("update")).toBe("Undo")
		expect(undoLabel("create")).toBe("Undo")
	})
})

describe("actionIcon", () => {
	it("tells a tournament creation from other creations by its summary", () => {
		expect(
			actionIcon({ action: "create", summary: "Created tournament Pohár" }),
		).toBe(Trophy)
		expect(
			actionIcon({ action: "create", summary: "Recorded match A 10:8 B" }),
		).toBe(Plus)
	})

	it("shows a taken-back winning goal as an undo", () => {
		expect(
			actionIcon({
				action: "reopen",
				summary: "Winning goal undone: A 10:8 B",
			}),
		).toBe(Undo2)
	})

	it("falls back to the account icon", () => {
		expect(actionIcon({ action: "join", summary: "x" })).toBe(User)
	})
})
