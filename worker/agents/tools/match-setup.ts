import { z } from "zod"
import { START_RATING, winChance } from "../../domain/elo"
import type { MatchMode } from "../../domain/game-rules"
import { currentRole, type Side } from "../../domain/positions"
import { idInput } from "../../services/input-bounds"
import { type AgentApi, read, ToolRefusal } from "../agent-api"
import { defineTool } from "../define-tool"
import { playerRef, resolvePlayers } from "../resolve-players"
import { readMatch } from "./match-edit"
import { matchIdInput, resolveLineup, teamOf } from "./match-input"
import { shuffled } from "./shuffled"

type Lineup = { mode: MatchMode; blue: string[]; orange: string[] }
type ChancesParams = Lineup & { api: AgentApi }
type Finished = Awaited<ReturnType<typeof readMatch>>

// Whole percent that add up to 100, as the app shows them.
const chancesOf = async ({ api, mode, blue, orange }: ChancesParams) => {
	const { rows } = await read(api.leaderboard.$get({ query: { mode } }))
	const ratingsOf = (ids: string[]) =>
		ids.map(
			(id) => rows.find((row) => row.playerId === id)?.rating ?? START_RATING,
		)
	const chanceBlue = Math.round(
		100 * winChance({ blue: ratingsOf(blue), orange: ratingsOf(orange) }),
	)
	return { blue: chanceBlue, orange: 100 - chanceBlue }
}

// A pair starts a rematch in the positions it finished in, defense first.
const endLineup = (
	match: Pick<Finished, "blue" | "orange" | "roleSwaps">,
	side: Side,
) =>
	match[side]
		.map(({ id, role }) => ({
			id,
			role: role && currentRole({ role, side, swaps: match.roleSwaps }),
		}))
		.toSorted(
			(left, right) =>
				Number(left.role === "attack") - Number(right.role === "attack"),
		)
		.map(({ id }) => id)

const lastMatch = async (api: AgentApi) => {
	const { lastMatch } = await read(
		// The last match is the same in every league.
		api.home.$get({ query: { mode: "1v1" } }),
	)
	if (!lastMatch) throw new ToolRefusal("No match has been played yet.")
	return lastMatch
}

export const matchSetupTools = [
	defineTool({
		name: "start_live_match",
		title: "Start live match",
		description:
			"Starts a match that is about to be played, to be scored goal by goal with score_goal. For a match that is already over use record_match. The mode follows from the lineup: 1 against 1, 2 against 2, or 2 against 1. Only one match runs at a time: a running one is paused, whoever plays it, so check list_live_matches first. The exception is a match these same two teams are already playing, on either side and in the same tournament or outside one: it goes on, and is returned as it stands. Returns the live match with its id.",
		kind: "write",
		input: z.strictObject({
			blue: teamOf("blue"),
			orange: teamOf("orange"),
			tournamentId: idInput
				.optional()
				.describe(
					"Plays the match as the open tournament pairing of these two sides; without it the match is outside tournaments. Not for 2 against 1.",
				),
		}),
		run: async ({ blue, orange, tournamentId }, { api }) =>
			read(
				api.live.$post({
					json: {
						...(await resolveLineup({ api, blue, orange })),
						tournamentId,
					},
				}),
			),
	}),
	defineTool({
		name: "rematch",
		title: "Rematch",
		description:
			"Starts a live match with the players of a finished one, each pair in the positions it finished in. Always outside tournaments. Like start_live_match, it pauses a running match, or returns the one these teams are already playing. Returns the live match.",
		kind: "write",
		input: z.strictObject({
			matchId: matchIdInput
				.optional()
				.describe(
					"The finished match to repeat. Default: the last match played outside tournaments",
				),
			swapSides: z
				.boolean()
				.default(false)
				.describe("true: blue plays orange and the other way round"),
		}),
		run: async ({ matchId, swapSides }, { api }) => {
			const match =
				matchId === undefined
					? await lastMatch(api)
					: await readMatch({ api, id: matchId })
			const blue = endLineup(match, "blue")
			const orange = endLineup(match, "orange")
			return read(
				api.live.$post({
					json: {
						mode: match.mode,
						blue: swapSides ? orange : blue,
						orange: swapSides ? blue : orange,
					},
				}),
			)
		},
	}),
	defineTool({
		name: "draw_teams",
		title: "Shuffle teams",
		description:
			"Draws random teams and positions for four players of a 2v2. Starts nothing: pass the drawn sides to start_live_match. Returns both sides in the order [defense, attack] and each side's chance to win in percent.",
		kind: "read",
		input: z.strictObject({ players: z.array(playerRef).length(4) }),
		run: async ({ players }, { api }) => {
			const ids = await resolvePlayers({ api, refs: players })
			if (new Set(ids).size !== ids.length) {
				throw new ToolRefusal("The same player is listed twice.")
			}
			const listed = await read(api.players.$get())
			const drawn = shuffled(ids)
			const blue = drawn.slice(0, 2)
			const orange = drawn.slice(2)
			const seated = (side: string[]) =>
				side.map((id) => ({
					id,
					name: listed.find((player) => player.id === id)?.name,
				}))
			return {
				blue: seated(blue),
				orange: seated(orange),
				winChance: await chancesOf({ api, mode: "2v2", blue, orange }),
			}
		},
	}),
	defineTool({
		name: "get_win_chance",
		title: "Win chance",
		description:
			"Each side's chance to win in percent, from the players' current ELO in the league of that mode; a player new to the league counts as 1000. For a match in play, it is the chance from before it started.",
		kind: "read",
		input: z.strictObject({ blue: teamOf("blue"), orange: teamOf("orange") }),
		run: async ({ blue, orange }, { api }) => {
			const lineup = await resolveLineup({ api, blue, orange })
			return { mode: lineup.mode, ...(await chancesOf({ api, ...lineup })) }
		},
	}),
]
