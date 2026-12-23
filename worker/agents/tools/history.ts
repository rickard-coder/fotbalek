import { z } from "zod"
import { idInput } from "../../services/input-bounds"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"
import { timeInput } from "../times"

export const historyTools = [
	defineTool({
		name: "list_history",
		title: "Historie změn",
		description:
			'The log of who changed what (matches, players, tournaments, accounts), newest first, 50 changes a page; a shorter page is the last one. "summary" says in Czech what happened. "canUndo" tells whether undo_change will let this user take the change back; "undoable" without "canUndo" means someone else may. Only the latest change of a record can be undone. This is not the list of matches played.',
		kind: "read",
		input: z
			.object({
				before: timeInput
					.refine((time) => time > 0, "Must be after 1970.")
					.optional()
					.describe(
						'Only changes older than this. For the next page: "at" of the previous page\'s last change.',
					),
				beforeId: idInput
					.optional()
					.describe(
						'For the next page, together with "before": "id" of the previous page\'s last change.',
					),
			})
			.refine(
				({ before, beforeId }) => !beforeId || before !== undefined,
				'"beforeId" works only together with "before".',
			),
		run: ({ before, beforeId }, { api }) =>
			read(api.history.$get({ query: { before, beforeId } })),
	}),
	defineTool({
		name: "undo_change",
		title: "Vrátit změnu",
		description:
			"Takes one change back: restores what was deleted or cancelled, returns an edit to its previous values, splits merged players, and removes what the change created. Needs the same rights as making the change. Refused when the record has changed since; then undo the newer change first. Deleted records are purged after 30 days. The undo is itself a new change; its returned id can be undone too.",
		kind: "write",
		input: z.object({
			changeId: idInput.describe(
				'Id of a change with "canUndo" in list_history',
			),
		}),
		run: ({ changeId }, { api }) =>
			read(api.history[":id"].undo.$post({ param: { id: changeId } })),
	}),
]
