import { z } from "zod"
import { match } from "../../db/schema"
import { idInput } from "../../services/input-bounds"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"
import { pausedMatchId, runningMatchId } from "./live-match-id"
import { matchIdInput } from "./match-input"
import { matchSetupTools } from "./match-setup"

const DRIVERS =
	"Allowed to the match's players, whoever started it, and admins."

const running = {
	matchId: idInput
		.optional()
		.describe("Live match id. Default: the match running now"),
}
const sideInput = z.enum(["blue", "orange"])

export const liveTools = [
	...matchSetupTools,
	defineTool({
		name: "get_home",
		title: "Přehled",
		description:
			"The app's home screen in one call: the running match, paused matches, the last finished match outside tournaments (rematchable says whether all its players can still play), and the top 5 of one league by ELO with its player and match counts. The whole table is in get_leaderboard.",
		kind: "read",
		input: z.strictObject({
			league: z
				.enum(match.mode.enumValues)
				.default("1v1")
				.describe("Each mode has its own ELO league"),
		}),
		run: async ({ league }, { api }) => {
			const [live, home] = await Promise.all([
				read(api.live.$get()),
				read(api.home.$get({ query: { mode: league } })),
			])
			return { ...live, league, ...home }
		},
	}),
	defineTool({
		name: "list_live_matches",
		title: "Rozehrané zápasy",
		description:
			"Matches that are not over: the running one (null when none; there is never more than one) and the paused ones. Each with its id, score, goal order, playing time and who holds which position now.",
		kind: "read",
		input: z.strictObject({}),
		run: (_, { api }) => read(api.live.$get()),
	}),
	defineTool({
		name: "get_live_match",
		title: "Živý zápas",
		description:
			"One match in detail: status (live, paused or finished), score, goal order, playing time and current positions. Works for a finished match too; then ratingChanges gives each player's ELO before and after, blue's players first.",
		kind: "read",
		input: z.strictObject(running),
		run: async ({ matchId }, { api }) =>
			read(
				api.live[":id"].$get({
					param: { id: await runningMatchId({ api, matchId }) },
				}),
			),
	}),
	defineTool({
		name: "score_goal",
		title: "Gól",
		description: `Adds one goal to a side of the running match. The goal that makes it 10 or more with a lead of 2 ends and logs the match: status turns "finished" and ratingChanges gives the ELO. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject({ ...running, side: sideInput }),
		run: async ({ matchId, side }, { api }) =>
			read(
				api.live[":id"].goal.$post({
					param: { id: await runningMatchId({ api, matchId }) },
					json: { side },
				}),
			),
	}),
	defineTool({
		name: "undo_last_goal",
		title: "Vrátit gól",
		description: `Takes back the last goal of the running match, whichever side scored it. To take a goal off a given side use remove_goal; for the winning goal of a match that has ended use reopen_match. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject(running),
		run: async ({ matchId }, { api }) =>
			read(
				api.live[":id"]["undo-goal"].$post({
					param: { id: await runningMatchId({ api, matchId }) },
					json: {},
				}),
			),
	}),
	defineTool({
		name: "remove_goal",
		title: "Ubrat gól",
		description: `Takes one goal, its latest, off the given side of the running match. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject({ ...running, side: sideInput }),
		run: async ({ matchId, side }, { api }) =>
			read(
				api.live[":id"]["remove-goal"].$post({
					param: { id: await runningMatchId({ api, matchId }) },
					json: { side },
				}),
			),
	}),
	defineTool({
		name: "reopen_match",
		title: "Vrátit vítězný gól",
		description: `Takes back the winning goal of a match that ended by live scoring, so it runs again and is no longer logged. Only within 10 minutes of the end, while the match has not been changed and no later match of its tournament was entered. Pauses another running match. A match logged by record_match cannot be reopened; edit it. ${DRIVERS} Returns the running match.`,
		kind: "write",
		input: z.strictObject({
			matchId: matchIdInput.describe(
				"The finished match, from score_goal or list_matches",
			),
		}),
		run: ({ matchId }, { api }) =>
			read(
				api.live[":id"]["undo-goal"].$post({
					param: { id: matchId },
					json: { reopen: true },
				}),
			),
	}),
	defineTool({
		name: "swap_positions",
		title: "Prohodit pozice",
		description: `The pair on one side trades defense and attack, from the current score on. At 0:0 it corrects the starting positions; again at the same score it takes the swap back. Works for a paused match too, when named. Refused for a side with one player. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject({ ...running, side: sideInput }),
		run: async ({ matchId, side }, { api }) =>
			read(
				api.live[":id"]["swap-roles"].$post({
					param: { id: await runningMatchId({ api, matchId }) },
					json: { side },
				}),
			),
	}),
	defineTool({
		name: "pause_match",
		title: "Přerušit zápas",
		description: `Pauses the running match and its clock; resume_match continues it. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject(running),
		run: async ({ matchId }, { api }) =>
			read(
				api.live[":id"].pause.$post({
					param: { id: await runningMatchId({ api, matchId }) },
				}),
			),
	}),
	defineTool({
		name: "resume_match",
		title: "Pokračovat v zápase",
		description: `Continues a paused match; another running match is paused. ${DRIVERS} Returns the match.`,
		kind: "write",
		input: z.strictObject({
			matchId: idInput
				.optional()
				.describe("Paused match id. Default: the only paused match"),
		}),
		run: async ({ matchId }, { api }) =>
			read(
				api.live[":id"].resume.$post({
					param: { id: await pausedMatchId({ api, matchId }) },
				}),
			),
	}),
	defineTool({
		name: "cancel_live_match",
		title: "Zrušit zápas",
		description: `Throws away a match that is not over, running or paused, without logging a result. A paused one has to be named. ${DRIVERS} Returns a changeId; undo_change brings the match back paused.`,
		kind: "destructive",
		input: z.strictObject(running),
		run: async ({ matchId }, { api }) =>
			read(
				api.live[":id"].cancel.$post({
					param: { id: await runningMatchId({ api, matchId }) },
				}),
			),
	}),
]
