import { z } from "zod"
import { match } from "../../db/schema"
import { idInput } from "../../services/input-bounds"
import { read, ToolRefusal } from "../agent-api"
import { defineTool } from "../define-tool"
import { timeInput } from "../times"
import { editedLineup, mirrored, readMatch } from "./match-edit"
import {
	inPlayOrder,
	matchIdInput,
	resolveLineup,
	roleSwapsInput,
	teamOf,
} from "./match-input"

const API_PAGE = 50

const goals = z.number().int()
const minutes = z
	.number()
	.int()
	.positive()
	.describe("How long it took, in whole minutes, at most 180")
const playedAt = timeInput.describe(
	"When it was played, ISO 8601 with an offset, e.g. 2026-12-23T15:20:00+01:00. Not in the future; at most 7 days back, for an admin back to 2020",
)
const versionInput = z
	.number()
	.int()
	.describe("The match's current version, from get_match or list_matches")

const SCORES =
	"Final scores: the winner has 10 and leads by at least 2, or the match ran past 10 and ended at a lead of exactly 2 (11:9, 12:10). 10:9 or 12:5 is refused."
const MATCH_SHAPE =
	"id, version, mode, score, times, tournamentId, each side's players with their starting positions, position swaps, and ratingChange, the ELO each player of a side won or lost"
const WHO_MAY =
	"Allowed to the match's players and whoever logged it, for 7 days from when it was played or logged, whichever is later; to an admin always."

export const matchesTools = [
	defineTool({
		name: "record_match",
		title: "Zapsat výsledek",
		description: `Logs a match that is already over, in one call. The mode follows from the lineup: 1 against 1, 2 against 2, or 2 against 1. ${SCORES} Colors rarely matter to people: when none are named, put the first side mentioned on blue. Calling it twice logs two matches. Returns the logged match to confirm back: ${MATCH_SHAPE}. A mistake is fixed with edit_match or delete_match.`,
		kind: "write",
		input: z.strictObject({
			blue: teamOf("blue"),
			orange: teamOf("orange"),
			scoreBlue: goals.describe("Goals of the blue side"),
			scoreOrange: goals.describe("Goals of the orange side"),
			playedAt: playedAt
				.optional()
				.describe(
					"When it was played, ISO 8601 with an offset; leave out for now. Not in the future; at most 7 days back, for an admin back to 2020",
				),
			durationMinutes: minutes.optional(),
			roleSwaps: roleSwapsInput.optional(),
			tournamentId: idInput
				.optional()
				.describe(
					"Counts the match in this tournament. The pairing is found from the players, on either side; it is refused unless exactly these two sides still have a match to play there. Not for 2 against 1.",
				),
		}),
		run: async ({ blue, orange, roleSwaps, ...result }, { api }) => {
			const { id } = await read(
				api.matches.$post({
					json: {
						...result,
						...(await resolveLineup({ api, blue, orange })),
						roleSwaps: roleSwaps && inPlayOrder(roleSwaps),
					},
				}),
			)
			return readMatch({ api, id })
		},
	}),
	defineTool({
		name: "list_matches",
		title: "Zápasy",
		description: `Finished matches, newest first: ${MATCH_SHAPE}. Matches still being played are in list_live_matches. "olderThan" in the answer opens the next page; null means there are no more.`,
		kind: "read",
		input: z.strictObject({
			mode: z.enum(match.mode.enumValues).optional(),
			tournamentId: idInput
				.optional()
				.describe("Only matches of this tournament"),
			inTournament: z
				.literal(true)
				.optional()
				.describe("Only matches played in any tournament"),
			limit: z.number().int().min(1).max(API_PAGE).default(20),
			olderThan: z
				.strictObject({
					playedAt: timeInput,
					createdAt: timeInput,
					id: idInput,
				})
				.optional()
				.describe("The olderThan of the previous answer, unchanged"),
		}),
		run: async (
			{ mode, tournamentId, inTournament, limit, olderThan },
			{ api },
		) => {
			const page = await read(
				api.matches.$get({
					query: {
						mode,
						tournamentId,
						tournament: inTournament && "any",
						before: olderThan?.playedAt,
						beforeCreatedAt: olderThan?.createdAt,
						beforeId: olderThan?.id,
					},
				}),
			)
			const matches = page.slice(0, limit)
			const last = matches.at(-1)
			const more = page.length > limit || page.length === API_PAGE
			return {
				matches,
				olderThan:
					more && last
						? {
								playedAt: last.playedAt,
								createdAt: last.createdAt,
								id: last.id,
							}
						: null,
			}
		},
	}),
	defineTool({
		name: "get_match",
		title: "Zápas",
		description: `One finished match: ${MATCH_SHAPE}. For a match still being played, or each player's ELO before and after, use get_live_match.`,
		kind: "read",
		input: z.strictObject({ matchId: matchIdInput }),
		run: ({ matchId }, { api }) => readMatch({ api, id: matchId }),
	}),
	defineTool({
		name: "edit_match",
		title: "Upravit zápas",
		description: `Changes a finished match; anything left out stays. Also puts a match into a tournament or takes it out. ${SCORES} ${WHO_MAY} To correct positions, send that side in the other order. To trade blue and orange use swap_match_sides. ELO is recalculated. Returns the match as it is now.`,
		kind: "write",
		input: z.strictObject({
			matchId: matchIdInput,
			version: versionInput,
			blue: teamOf("blue").optional(),
			orange: teamOf("orange").optional(),
			scoreBlue: goals.optional(),
			scoreOrange: goals.optional(),
			playedAt: playedAt.optional(),
			durationMinutes: minutes
				.nullable()
				.optional()
				.describe(
					"How long it took, in whole minutes, at most 180; null forgets it",
				),
			roleSwaps: roleSwapsInput
				.optional()
				.describe(
					"Replaces all position swaps; [] removes them. Needed when a new score is lower than a stored swap's.",
				),
			tournamentId: idInput
				.nullable()
				.optional()
				.describe(
					"Puts the match into this tournament, if these two sides still have a match to play there; null takes it out. A match changed to 2 against 1 has to be taken out.",
				),
		}),
		run: async ({ matchId, version, ...changes }, { api }) => {
			if (Object.values(changes).every((value) => value === undefined)) {
				throw new ToolRefusal("Nothing to change.")
			}
			const { blue, orange, roleSwaps, ...rest } = changes
			const lineup =
				blue || orange
					? await editedLineup({
							api,
							match: await readMatch({ api, id: matchId }),
							blue,
							orange,
							roleSwaps,
						})
					: {}
			await read(
				api.matches[":id"].$patch({
					param: { id: matchId },
					json: {
						version,
						...rest,
						...(roleSwaps && { roleSwaps: inPlayOrder(roleSwaps) }),
						...lineup,
					},
				}),
			)
			return readMatch({ api, id: matchId })
		},
	}),
	defineTool({
		name: "swap_match_sides",
		title: "Prohodit týmy",
		description: `Trades blue and orange of a finished match when it was logged with the colors the wrong way round: players, scores and position swaps move together, so the winner stays the same. ${WHO_MAY} Returns the match as it is now.`,
		kind: "write",
		input: z.strictObject({ matchId: matchIdInput, version: versionInput }),
		run: async ({ matchId, version }, { api }) => {
			const current = await readMatch({ api, id: matchId })
			await read(
				api.matches[":id"].$patch({
					param: { id: matchId },
					json: { version, ...mirrored(current) },
				}),
			)
			return readMatch({ api, id: matchId })
		},
	}),
	defineTool({
		name: "delete_match",
		title: "Smazat zápas",
		description: `Deletes a finished match and recalculates ELO. ${WHO_MAY} Returns a changeId; undo_change brings the match back. For a match still being played use cancel_live_match.`,
		kind: "destructive",
		input: z.strictObject({ matchId: matchIdInput }),
		run: ({ matchId }, { api }) =>
			read(api.matches[":id"].$delete({ param: { id: matchId } })),
	}),
]
