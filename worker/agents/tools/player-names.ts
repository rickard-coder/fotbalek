import { type AgentApi, read } from "../agent-api"
import { findPlayer } from "../resolve-players"

type NamedPlayersParams = { api: AgentApi; refs: string[] }

// Like resolvePlayers, for answers that also say who the players are.
export const namedPlayers = async ({ api, refs }: NamedPlayersParams) => {
	const players = await read(api.players.$get())
	return refs.map((ref) => {
		const { id, name } = findPlayer({ players, ref })
		return { id, name }
	})
}
