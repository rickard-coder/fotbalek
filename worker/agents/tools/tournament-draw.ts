import { ToolRefusal } from "../agent-api"
import { shuffled } from "./shuffled"

type Drawn = { id: string; name: string }

// Random pairs with everyone in exactly one of them.
export const drawPairs = (players: Drawn[]) => {
	const twice = players.find(
		({ id }, index) => players.findIndex((other) => other.id === id) !== index,
	)
	if (twice) throw new ToolRefusal(`${twice.name} is listed twice.`)
	if (players.length % 2 === 1) {
		throw new ToolRefusal(
			`${players.length} players can't be split into pairs. Add one or leave one out.`,
		)
	}
	const drawn = shuffled(players)
	return drawn.flatMap((player, index) =>
		index % 2 === 0 ? [[player, drawn[index + 1]!]] : [],
	)
}
