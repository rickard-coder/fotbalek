import { z } from "zod"
import { nameInput } from "../../services/input-bounds"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"
import { playerRef, resolvePlayers } from "../resolve-players"
import { namedPlayers } from "./player-names"

const nameHint = "At most 40 characters, not used by another player"

export const playersTools = [
	defineTool({
		name: "list_players",
		title: "Hráči",
		description:
			"All players with their id, name, version and whether they have an account. Those who played most in the last 30 days come first.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.players.$get()),
	}),
	defineTool({
		name: "add_player",
		title: "Přidat hráče",
		description:
			"Adds a player without an account, so they can be put in matches and tournaments. Only when the user asks for a new player: check list_players first, because the person may already be there under a slightly different name. Any member may do it. Returns the new player's id, name and version.",
		kind: "write",
		input: z.object({ name: nameInput.describe(nameHint) }),
		run: ({ name }, { api }) => read(api.players.$post({ json: { name } })),
	}),
	defineTool({
		name: "rename_player",
		title: "Přejmenovat hráče",
		description:
			"Changes a player's name everywhere, past matches included. Anyone may rename a player without an account; one with an account only that player or an admin. Returns the id, name and new version. If one person exists twice under two names, use merge_players instead.",
		kind: "write",
		input: z.object({
			player: playerRef,
			newName: nameInput.describe(nameHint),
			version: z
				.number()
				.int()
				.describe("The player's current version from list_players"),
		}),
		run: async ({ player, newName, version }, { api }) => {
			const [id] = await resolvePlayers({ api, refs: [player] })
			return read(
				api.players[":id"].$patch({
					param: { id: id! },
					json: { name: newName, version },
				}),
			)
		},
	}),
	defineTool({
		name: "merge_players",
		title: "Sloučit hráče",
		description:
			'Joins two records of one person: "duplicate" DISAPPEARS and all its matches and tournament entries move to "keep", which STAYS with its own name. Confirm with the user which is which before calling. Refused when the duplicate has an account (then swap the two, if the other has none), when the duplicate is in an unfinished match or tournament, or when the two were ever in the same match or the same tournament. If "keep" has an account, only that player or an admin may do it. Returns who was removed, who was kept, and a changeId for undo_change.',
		kind: "destructive",
		input: z.object({
			duplicate: playerRef.describe(
				"The player who DISAPPEARS: id, full name, or a whole word of the name only one player has",
			),
			keep: playerRef.describe(
				"The player who STAYS and gets the matches: id, full name, or a whole word of the name only one player has",
			),
		}),
		run: async ({ duplicate, keep }, { api }) => {
			const [removed, kept] = await namedPlayers({
				api,
				refs: [duplicate, keep],
			})
			const { changeId } = await read(
				api.players[":id"].merge.$post({
					param: { id: removed!.id },
					json: { intoId: kept!.id },
				}),
			)
			return { removed, kept, changeId }
		},
	}),
	defineTool({
		name: "delete_player",
		title: "Smazat hráče",
		description:
			"Takes a player off the list, so they can't be picked any more. One who has played is only hidden: their matches stay and nobody's results change. Any member may do it, but a player with an account can't be deleted, nor one in an unfinished match or tournament. For a person listed twice use merge_players, which keeps their matches together. Returns who was deleted and a changeId for undo_change; a player who never played is gone for good after 30 days.",
		kind: "destructive",
		input: z.object({ player: playerRef }),
		run: async ({ player }, { api }) => {
			const [deleted] = await namedPlayers({ api, refs: [player] })
			const { changeId } = await read(
				api.players[":id"].$delete({ param: { id: deleted!.id } }),
			)
			return { deleted, changeId }
		},
	}),
]
