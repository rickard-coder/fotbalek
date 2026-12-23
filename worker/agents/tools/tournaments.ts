import { z } from "zod"
import {
	idInput,
	MAX_ENTRANTS,
	MAX_TEAM_SIZE,
	nameInput,
} from "../../services/input-bounds"
import { read } from "../agent-api"
import { defineTool } from "../define-tool"
import { playerRef, resolvePlayers } from "../resolve-players"
import { namedPlayers } from "./player-names"
import { changedTournament, tournamentDetail } from "./tournament-detail"
import { drawPairs } from "./tournament-draw"

const tournamentId = idInput.describe("Tournament id from list_tournaments")
const tournamentName = nameInput.trim().min(1).describe("At most 60 characters")
const format = z
	.enum(["round_robin", "knockout", "group_knockout"])
	.describe(
		"round_robin: everyone plays everyone once, 3 points for a win. knockout: a bracket, the loser is out. group_knockout: everyone plays everyone once, then the best four play a bracket",
	)
const entrantPlayers = z
	.array(playerRef)
	.min(1)
	.max(MAX_TEAM_SIZE)
	.describe("One player in a 1v1 tournament, two in a 2v2 one")

const RUNNERS = "Only the tournament's creator or an admin may do it."
const RETURNS =
	"Returns the tournament with its entrants and bracket; get_tournament adds the schedule and standings."

export const tournamentsTools = [
	defineTool({
		name: "list_tournaments",
		title: "Tournaments",
		description:
			"All tournaments, newest first: id, name, format, mode, when each was created, its number of entrants, whether it is finished and who won. Use get_tournament for the pairings, standings and bracket of one.",
		kind: "read",
		input: z.object({}),
		run: (_, { api }) => read(api.tournaments.$get()),
	}),
	defineTool({
		name: "get_tournament",
		title: "Tournament",
		description: `One tournament in full, with the url to share.
- tournament: name, format, mode, version (update_tournament needs it), whether you created it (mine), bracketStarted, finished, winner (null until finished, and when the first two of a round robin are level).
- entrants: a player or a pair each, with the player ids. removedAt: taken out before the bracket started; withdrawnAt: gave up after it started.
- standings: the group table, best first.
- schedule.upcoming: the pairings that can be played now, schedule.played: the results.
- bracket: every slot with sides a and b. A first-round slot with one side empty is a bye; walkover means the other side withdrew. In group_knockout the bracket is only a preview until all group matches are played.
To play a pairing from schedule.upcoming, call start_live_match (scored goal by goal) or record_match (already over) with this tournamentId and, as blue and orange, the players listed in entrants under the pairing's two entrantIds; either side may be blue. A pairing with inProgress true already has an unfinished match, matchId, being played or paused: go on with that one, don't start another.`,
		kind: "read",
		input: z.object({ tournamentId }),
		run: ({ tournamentId: id }, { api }) => tournamentDetail({ api, id }),
	}),
	defineTool({
		name: "draw_pairs",
		title: "Draw pairs",
		description:
			"Draws random pairs for a 2v2 tournament from an even number of players. Saves nothing: show the pairs to the user, draw again if they want, then pass them to create_tournament as entrants.",
		kind: "read",
		input: z.object({
			players: z
				.array(playerRef)
				.min(4)
				.max(MAX_ENTRANTS * MAX_TEAM_SIZE),
		}),
		run: async ({ players }, { api }) => ({
			pairs: drawPairs(await namedPlayers({ api, refs: players })),
		}),
	}),
	defineTool({
		name: "create_tournament",
		title: "New tournament",
		description: `Creates a tournament of 2 to ${MAX_ENTRANTS} entrants; no player may be in it twice. The order of entrants is their seeding in a knockout, best first: the best meet the last ones, or get a bye. The mode can't be changed later, the format only before the first match. Any member may do it. ${RETURNS}`,
		kind: "write",
		input: z.object({
			name: tournamentName,
			format,
			mode: z
				.enum(["1v1", "2v2"])
				.describe("1v1: single players. 2v2: fixed pairs"),
			entrants: z.array(entrantPlayers).min(2).max(MAX_ENTRANTS),
		}),
		run: async ({ entrants, ...rest }, { api }) => {
			const refs = entrants.flat()
			const ids = await resolvePlayers({ api, refs })
			const idOf = new Map(refs.map((ref, index) => [ref, ids[index]!]))
			const { id } = await read(
				api.tournaments.$post({
					json: {
						...rest,
						entrants: entrants.map((players) => ({
							players: players.map((ref) => idOf.get(ref)!),
						})),
					},
				}),
			)
			return changedTournament({ api, id })
		},
	}),
	defineTool({
		name: "update_tournament",
		title: "Edit tournament",
		description: `Renames a tournament or changes its format. The name can change any time. The format only while the tournament has no match at all, not even one being played, and changing it drops a bracket order set by hand. ${RUNNERS} ${RETURNS}`,
		kind: "write",
		input: z
			.object({
				tournamentId,
				version: z
					.number()
					.int()
					.describe("tournament.version from get_tournament"),
				newName: tournamentName.optional(),
				format: format.optional(),
			})
			.refine(
				(changes) =>
					changes.newName !== undefined || changes.format !== undefined,
				"Give newName or format",
			),
		run: async ({ tournamentId: id, newName, ...changes }, { api }) => {
			await read(
				api.tournaments[":id"].$patch({
					param: { id },
					json: { ...changes, name: newName },
				}),
			)
			return changedTournament({ api, id })
		},
	}),
	defineTool({
		name: "delete_tournament",
		title: "Delete tournament",
		description: `Deletes a tournament with its schedule, standings and bracket. Matches played in it stay as matches. ${RUNNERS} Returns a changeId; undo_change brings the tournament back within 30 days.`,
		kind: "destructive",
		input: z.object({ tournamentId }),
		run: ({ tournamentId: id }, { api }) =>
			read(api.tournaments[":id"].$delete({ param: { id } })),
	}),
	defineTool({
		name: "add_entrant",
		title: "Add player or pair",
		description: `Adds a player (1v1) or a pair (2v2) to a tournament, as the last seed. Possible until the first bracket match is started or recorded; in round_robin always. In a group they get a match against everyone, so a finished group opens again. No player may be in a tournament twice. ${RUNNERS} Returns the new entrantId and the tournament with its entrants and bracket.`,
		kind: "write",
		input: z.object({ tournamentId, players: entrantPlayers }),
		run: async ({ tournamentId: id, players }, { api }) => {
			const added = await read(
				api.tournaments[":id"].entrants.$post({
					param: { id },
					json: { players: await resolvePlayers({ api, refs: players }) },
				}),
			)
			return { entrantId: added.id, ...(await changedTournament({ api, id })) }
		},
	}),
	defineTool({
		name: "remove_entrant",
		title: "Remove player or pair",
		description: `Takes an entrant out of a tournament. What it does depends on tournament.bracketStarted:
- false (always so in round_robin): the entrant leaves the standings and the bracket and their unplayed matches vanish. Matches they already played stay, and still count for their opponents in the standings. At least two entrants must stay.
- true: the entrant withdraws. Bracket matches already played stand, and the opponent of their next one goes through by walkover.
${RUNNERS} ${RETURNS}`,
		kind: "destructive",
		input: z.object({
			tournamentId,
			entrantId: idInput.describe("Id from entrants in get_tournament"),
		}),
		run: async ({ tournamentId: id, entrantId }, { api }) => {
			await read(
				api.tournaments[":id"].entrants[":entrantId"].$delete({
					param: { id, entrantId },
				}),
			)
			return changedTournament({ api, id })
		},
	}),
	defineTool({
		name: "set_bracket_order",
		title: "Bracket order",
		description: `Seeds a tournament's bracket by hand. Give every entrant of the bracket exactly once, best seed first: with four, the 1st meets the 4th and the 2nd meets the 3rd; when the number isn't 4, 8, 16…, the first seeds get byes. To swap two entrants, swap their places in the current order.
- knockout: possible until the first bracket match is started or recorded. All entrants not removed; the current order is tournament.bracketOrder, or when that is null, entrants by seed.
- group_knockout: possible only after the last group match and before the first bracket match. Only the top four of the standings (all, if fewer); the current order is tournament.bracketOrder, or when that is null, the standings. Adding or removing an entrant, or a changed result that puts somebody else in the top four, drops the order.
- round_robin: never, it has no bracket.
${RUNNERS} ${RETURNS}`,
		kind: "write",
		input: z.object({
			tournamentId,
			entrantIds: z
				.array(idInput)
				.min(2)
				.max(MAX_ENTRANTS)
				.describe("Entrant ids from get_tournament, best seed first"),
		}),
		run: async ({ tournamentId: id, entrantIds }, { api }) => {
			await read(
				api.tournaments[":id"]["bracket-order"].$put({
					param: { id },
					json: { entrantIds },
				}),
			)
			return changedTournament({ api, id })
		},
	}),
]
