import { z } from "zod"
import { nameKey } from "../domain/name-key"
import { type AgentApi, read, ToolRefusal } from "./agent-api"

export const playerRef = z
	.string()
	.min(1)
	.describe(
		"Player id, full name, or a whole word of the name only one player has",
	)

type Listed = { id: string; name: string }
type FindPlayerParams = { players: Listed[]; ref: string }
type ResolvePlayersParams = { api: AgentApi; refs: string[] }

const folded = (name: string) =>
	nameKey(name)
		.normalize("NFD")
		.replace(/\p{Mn}/gu, "")

const namesOf = (players: Listed[]) =>
	players.map(({ id, name }) => `${name} (${id})`).join(", ")

// From the strictest reading to the loosest; the first that finds anyone
// decides, and it has to find exactly one player.
export const findPlayer = ({ players, ref }: FindPlayerParams) => {
	const wanted = folded(ref)
	const readings: ((player: Listed) => boolean)[] = [
		(player) => player.id === ref,
		(player) => nameKey(player.name) === nameKey(ref),
		(player) => folded(player.name) === wanted,
		(player) => ` ${folded(player.name)} `.includes(` ${wanted} `),
	]
	for (const reading of readings) {
		const found = players.filter(reading)
		if (found.length === 1) return found[0]!
		if (found.length > 1) {
			throw new ToolRefusal(
				`"${ref}" fits more than one player: ${namesOf(found)}. Ask which one is meant.`,
			)
		}
	}
	throw new ToolRefusal(
		`No player called "${ref}". Players: ${namesOf(players)}`,
	)
}

// Player ids for what the agent was told, in the same order.
export const resolvePlayers = async ({ api, refs }: ResolvePlayersParams) => {
	const players = await read(api.players.$get())
	return refs.map((ref) => findPlayer({ players, ref }).id)
}
