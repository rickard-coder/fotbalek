import { Plus, Trophy, User } from "lucide-react"
import { describe, expect, it } from "vitest"
import { actionIcon, undoLabel } from "./action-display"

describe("undoLabel", () => {
	it("says Obnovit for deletes and cancels, Rozdělit for merges, Vrátit otherwise", () => {
		expect(undoLabel("delete")).toBe("Obnovit")
		expect(undoLabel("cancel")).toBe("Obnovit")
		expect(undoLabel("merge")).toBe("Rozdělit")
		expect(undoLabel("update")).toBe("Vrátit")
		expect(undoLabel("create")).toBe("Vrátit")
	})
})

describe("actionIcon", () => {
	it("tells a tournament creation from other creations by its summary", () => {
		expect(
			actionIcon({ action: "create", summary: "Založen turnaj Pohár" }),
		).toBe(Trophy)
		expect(
			actionIcon({ action: "create", summary: "Zapsán zápas A 10:8 B" }),
		).toBe(Plus)
	})

	it("falls back to the account icon", () => {
		expect(actionIcon({ action: "join", summary: "x" })).toBe(User)
	})
})
