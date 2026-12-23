import { z } from "zod"
import type { MatchMode } from "../../domain/game-rules"
import type { RoleSwap, Side } from "../../domain/positions"
import { MAX_ROLE_SWAPS } from "../../domain/role-swaps"
import { idInput, MAX_TEAM_SIZE } from "../../services/input-bounds"
import type { AgentApi } from "../agent-api"
import { playerRef, resolvePlayers } from "../resolve-players"

type Lineup = { blue: string[]; orange: string[] }
type ResolveLineupParams = Lineup & { api: AgentApi }

export const matchIdInput = idInput.describe("Match id")

export const teamOf = (side: Side) =>
	z
		.array(playerRef)
		.min(1)
		.max(MAX_TEAM_SIZE)
		.describe(
			`The ${side} side: one player, or two in the order [defense, attack]`,
		)

export const roleSwapsInput = z
	.array(
		z.strictObject({
			side: z.enum(["blue", "orange"]),
			scoreBlue: z.number().int(),
			scoreOrange: z.number().int(),
		}),
	)
	.max(MAX_ROLE_SWAPS)
	.describe(
		"When a pair traded defense and attack during the match: the side and the score at that moment, a score still in play. Only for a side with two players.",
	)

// The mode follows from how many play on each side.
export const modeOf = ({ blue, orange }: Lineup): MatchMode => {
	if (blue.length !== orange.length) return "2v1"
	return blue.length === 2 ? "2v2" : "1v1"
}

export const resolveLineup = async ({
	api,
	blue,
	orange,
}: ResolveLineupParams) => {
	const ids = await resolvePlayers({ api, refs: [...blue, ...orange] })
	const lineup = {
		blue: ids.slice(0, blue.length),
		orange: ids.slice(blue.length),
	}
	return { mode: modeOf(lineup), ...lineup }
}

// The score only grows, so its sum puts the swaps in the order they happened.
export const inPlayOrder = (swaps: RoleSwap[]) =>
	swaps.toSorted(
		(left, right) =>
			left.scoreBlue + left.scoreOrange - right.scoreBlue - right.scoreOrange,
	)
