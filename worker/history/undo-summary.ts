const UNDONE = "Undone: "
const REDONE = "Redone: "

// The line for undoing a change. Undoing an undo brings the change back, so the
// two take turns instead of piling up, and a deleted thing says it is back.
export const undoSummary = (summary: string) => {
	if (summary.startsWith("Deleted "))
		return summary.replace("Deleted", "Restored")
	if (summary.startsWith("Restored ")) {
		return summary.replace("Restored", "Deleted")
	}
	if (summary.startsWith(UNDONE)) return REDONE + summary.slice(UNDONE.length)
	if (summary.startsWith(REDONE)) return UNDONE + summary.slice(REDONE.length)
	return UNDONE + summary
}
