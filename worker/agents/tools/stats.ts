import { z } from "zod"
import { monthStart } from "../../../src/lib/months"
import { EARLIEST_PLAYED_AT } from "../../domain/played-at"
import { leagueInput } from "../../services/list-leaderboard"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"
import { playerRef, resolvePlayers } from "../resolve-players"
import { timeInput } from "../times"
import { latestRatings } from "./stats-latest-ratings"

const league = z.object({
	mode: leagueInput.shape.mode.describe(
		"The league. Each mode is rated on its own, only from its own matches.",
	),
})

const since = timeInput
	.refine((time) => time >= EARLIEST_PLAYED_AT, "Must be 2020-01-01 or later.")
	.refine((time) => time <= Date.now(), "Must not be in the future.")

const isId = (ref: string) => z.uuid().safeParse(ref).success

export const statsTools = [
	defineTool({
		name: "get_leaderboard",
		title: "Leaderboard",
		description:
			'The all-time leaderboard of one league, best ELO first: rank, rating, matches played, won and lost, and form (the last 5 results, oldest first; "W" is a win, "L" a loss). Everyone starts at 1000. Players without a match in the league are left out. For who gained most lately use get_month_leaderboard.',
		kind: "read",
		input: league,
		run: ({ mode }, { api }) => read(api.leaderboard.$get({ query: { mode } })),
	}),
	defineTool({
		name: "get_month_leaderboard",
		title: "Leaderboard of the month",
		description:
			'The leaderboard of this calendar month in one league, ordered by ELO gained since the 1st (Prague time): gain, won, lost and the current rating. "idle" names the ranked players without a match in that time. Give "since" to count from another moment instead; the count always runs up to now, so a past month can\'t be cut off at its end.',
		kind: "read",
		input: league.extend({
			since: since
				.optional()
				.describe(
					"Count matches from this time on, ISO 8601 with an offset. Leave out for the current month.",
				),
		}),
		run: async ({ mode, since = monthStart(new Date()) }, { api }) => {
			const month = await read(
				api.leaderboard.month.$get({ query: { mode, since: String(since) } }),
			)
			// "since" doesn't end in "At", so it is made readable here.
			return { since: new Date(since).toISOString(), ...month }
		},
	}),
	defineTool({
		name: "get_elo_history",
		title: "ELO history",
		description:
			'How ratings moved in one league: for each player the ELO right after each of their newest matches, oldest first. "matchCount" is how many matches they have in the league; when it is higher than the number of points, raise "last" to see further back. Name "players" when you don\'t need everyone, above all with a high "last". "notPlayed" lists the asked-for players without a match in the league.',
		kind: "read",
		input: league.extend({
			players: z
				.array(playerRef)
				.min(1)
				.optional()
				.describe("Only these players. Leave out for everyone in the league."),
			last: z
				.int()
				.min(1)
				.max(1000)
				.default(10)
				.describe("How many of each player's newest matches to return"),
		}),
		run: async ({ mode, players: refs, last }, { api }) => {
			const wanted = refs && (await resolvePlayers({ api, refs }))
			const history = await read(api["elo-history"].$get({ query: { mode } }))
			const played = new Set(history.players.map(({ playerId }) => playerId))
			return {
				players: latestRatings({ ...history, wanted, last }),
				notPlayed: (refs ?? []).filter(
					(_, index) => !played.has(wanted![index]!),
				),
			}
		},
	}),
	defineTool({
		name: "get_position_elo",
		title: "ELO by position",
		description:
			"Two rankings, defense and attack, best first: a separate ELO for each position, counted only from 2v2 matches where all four players have a position. A match counts for the position the player held for most of its goals.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api["elo-positions"].$get()),
	}),
	defineTool({
		name: "get_player_profile",
		title: "Player profile",
		description:
			'One player\'s statistics in one league: rank (null without a match), rating, wins (winRate is 0 to 1), goals, form and streak ("W" is a win, "P" a loss), rating after the last 12 matches, best teammate, toughest opponent (won and lost are this player\'s results against them), results by position (2v2 only), and match lengths in milliseconds. "recent" holds the last 3 matches of any mode.',
		kind: "read",
		input: league.extend({ player: playerRef }),
		run: async ({ mode, player }, { api }) => {
			// An id goes straight through: a hidden player has a profile but is in no list of players.
			const id = isId(player)
				? player
				: (await resolvePlayers({ api, refs: [player] }))[0]!
			return read(
				api.players[":id"].profile.$get({ param: { id }, query: { mode } }),
			)
		},
	}),
]
