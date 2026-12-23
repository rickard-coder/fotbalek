import {
	GitMerge,
	Pencil,
	Plus,
	Trash2,
	Trophy,
	Undo2,
	User,
} from "lucide-react"

type ActionIconParams = { action: string; summary: string }

export const actionIcon = ({ action, summary }: ActionIconParams) => {
	if (action === "create")
		return summary.startsWith("Created tournament") ? Trophy : Plus
	if (action === "update") return Pencil
	if (action === "delete" || action === "cancel" || action === "hide")
		return Trash2
	if (action === "merge" || action === "split") return GitMerge
	if (action === "undo" || action === "reopen") return Undo2
	return User
}

export const undoLabel = (action: string) => {
	if (action === "delete" || action === "cancel" || action === "hide")
		return "Restore"
	if (action === "merge") return "Split"
	return "Undo"
}
