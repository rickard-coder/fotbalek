import type { InferResponseType } from "hono/client"
import type { RoleSwap, Side } from "../../domain/positions"
import { normaliseRoleSwaps } from "../../domain/role-swaps"
import { type AgentApi, read, ToolRefusal } from "../agent-api"
import { findPlayer } from "../resolve-players"
import { modeOf } from "./match-input"

type Match = InferResponseType<AgentApi["matches"][":id"]["$get"], 200>
type EditedLineupParams = {
	api: AgentApi
	match: Match
	blue?: string[]
	orange?: string[]
	roleSwaps?: RoleSwap[]
}

const idsOf = (seats: { id: string }[]) => seats.map(({ id }) => id)

export const readMatch = ({ api, id }: { api: AgentApi; id: string }) =>
	read(api.matches[":id"].$get({ param: { id } }))

// What a new lineup changes besides the players: the mode, and the swaps of a
// side that is no longer a pair, which it loses as in the app's form.
export const editedLineup = async ({
	api,
	match,
	blue,
	orange,
	roleSwaps,
}: EditedLineupParams) => {
	const listed = await read(api.players.$get())
	// A hidden player is not listed but may stay in a match they played.
	const hidden = [...match.blue, ...match.orange].filter(
		(seat) => !listed.some(({ id }) => id === seat.id),
	)
	const players = [...listed, ...hidden]
	const idsFor = (refs: string[] | undefined) =>
		refs?.map((ref) => findPlayer({ players, ref }).id)
	const sent = { blue: idsFor(blue), orange: idsFor(orange) }
	const lineup = {
		blue: sent.blue ?? idsOf(match.blue),
		orange: sent.orange ?? idsOf(match.orange),
	}
	const isPair = (side: Side) => lineup[side].length === 2
	const losesSwaps = match.roleSwaps.some(({ side }) => !isPair(side))
	return {
		...sent,
		mode: modeOf(lineup),
		...(roleSwaps === undefined && losesSwaps
			? {
					roleSwaps: normaliseRoleSwaps({
						...match,
						swaps: match.roleSwaps,
					}).filter(({ side }) => isPair(side)),
				}
			: {}),
	}
}

// Blue becomes orange and the other way round; scores and swaps go along.
export const mirrored = (match: Match) => {
	const seats = [match.blue, match.orange].filter(({ length }) => length === 2)
	// The API seats a sent pair as defense and attack, which would make up
	// positions nobody recorded and count them in the ELO by position.
	if (seats.flat().some(({ role }) => role === null)) {
		throw new ToolRefusal(
			"This older match has no positions recorded. Use edit_match with both sides in the order [defense, attack] and both scores.",
		)
	}
	return {
		blue: idsOf(match.orange),
		orange: idsOf(match.blue),
		scoreBlue: match.scoreOrange,
		scoreOrange: match.scoreBlue,
		roleSwaps: normaliseRoleSwaps({ ...match, swaps: match.roleSwaps }).map(
			(swap): RoleSwap => ({
				side: swap.side === "blue" ? "orange" : "blue",
				scoreBlue: swap.scoreOrange,
				scoreOrange: swap.scoreBlue,
			}),
		),
	}
}
