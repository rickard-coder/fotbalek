import { z } from "zod"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"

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
]
