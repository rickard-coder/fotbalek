import { beforeAll, describe, expect, it } from "vitest"
import {
	callTool,
	connectAgent,
	refusedTool,
} from "../../__support__/test-agent"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../../__support__/test-app"
import { TOURNAMENT_ONLY } from "../../domain/permissions"
import { STALE_VERSION } from "../../history/refuse-conflict"

type Side = { entrantId: string; label: string }
type Detail = {
	url: string
	tournament: {
		id: string
		name: string
		format: string
		mode: string
		mine: boolean
		bracketOrder: string[] | null
		createdAt: string
		version: number
		bracketStarted: boolean
		finished: boolean
		winner: string | null
	}
	entrants: {
		id: string
		label: string
		players: { id: string; name: string }[]
		removedAt: string | null
		withdrawnAt: string | null
	}[]
	groupProgress: { played: number; total: number }
	bracket: { round: number; a: string | null; b: string | null }[]
}
type FullDetail = Detail & {
	standings: { label: string; points: number }[]
	schedule: {
		played: unknown[]
		upcoming: { stage: string; blue: Side; orange: Side }[]
	}
}
type CreateParams = {
	name: string
	format?: string
	mode?: string
	entrants?: string[][]
}

let token: string
let otherToken: string
let adminToken: string
let cookie: string

beforeAll(async () => {
	await applyTestMigrations()
	const admin = await signInAdmin()
	const [petr, olga] = [
		await signInMember({ adminCookie: admin.cookie, name: "Petr" }),
		await signInMember({ adminCookie: admin.cookie, name: "Olga" }),
	]
	cookie = petr.cookie
	token = await connectAgent({ cookie })
	otherToken = await connectAgent({ cookie: olga.cookie })
	adminToken = await connectAgent({ cookie: admin.cookie })
	for (const name of ["Adam", "Bára", "Cyril", "Dana", "Eva"]) {
		await callTool({ token, name: "add_player", args: { name } })
	}
})

const singles = (...names: string[]) => names.map((name) => [name])

const createArgs = ({
	name,
	format = "knockout",
	mode = "1v1",
	entrants = singles("Adam", "Bára", "Cyril", "Dana"),
}: CreateParams) => ({ name, format, mode, entrants })

const created = (params: CreateParams) =>
	callTool<Detail>({
		token,
		name: "create_tournament",
		args: createArgs(params),
	})

const detailOf = (tournamentId: string) =>
	callTool<FullDetail>({
		token,
		name: "get_tournament",
		args: { tournamentId },
	})

const entrantOf = (detail: Detail, label: string) =>
	detail.entrants.find((listed) => listed.label === label)!.id

const labelsOf = (detail: Detail) =>
	detail.entrants
		.filter(({ removedAt }) => removedAt === null)
		.map(({ label }) => label)

// Plays the first open pairing with only what get_tournament says, as the
// match tools do.
const playNext = async (tournamentId: string) => {
	const { tournament, entrants, schedule } = await detailOf(tournamentId)
	const { blue, orange } = schedule.upcoming[0]!
	const playersOf = ({ entrantId }: Side) =>
		entrants
			.find(({ id }) => id === entrantId)!
			.players.map((player) => player.id)
	const response = await apiRequest({
		path: "/api/matches",
		method: "POST",
		cookie,
		body: {
			mode: tournament.mode,
			blue: playersOf(blue),
			orange: playersOf(orange),
			scoreBlue: 10,
			scoreOrange: 5,
			tournamentId,
			blueEntrantId: blue.entrantId,
			orangeEntrantId: orange.entrantId,
		},
	})
	if (!response.ok) throw new Error(await response.text())
	return { blue, orange }
}

describe("create_tournament", () => {
	it("creates it with players given by name, seeded in that order", async () => {
		const detail = await created({
			name: "Zimní pohár",
			mode: "2v2",
			entrants: [
				["adam", "bara"],
				["Cyril", "Dana"],
			],
		})

		expect(detail.tournament).toEqual({
			id: expect.any(String),
			name: "Zimní pohár",
			format: "knockout",
			mode: "2v2",
			mine: true,
			bracketOrder: null,
			createdAt: expect.stringMatching(/^\d{4}-.*Z$/),
			version: 1,
			bracketStarted: false,
			finished: false,
			winner: null,
		})
		expect(
			detail.entrants.map(({ players }) => players.map(({ name }) => name)),
		).toEqual([
			["Adam", "Bára"],
			["Cyril", "Dana"],
		])
		expect(new URL(detail.url).pathname).toBe(
			`/turnaje/${detail.tournament.id}`,
		)
	})

	it("refuses what makes no tournament", async () => {
		const refused = (params: Partial<CreateParams>) =>
			refusedTool({
				token,
				name: "create_tournament",
				args: createArgs({ name: "Nepovedený", ...params }),
			})

		expect(await refused({ entrants: singles("Adam", "Nikdo") })).toContain(
			'No player called "Nikdo"',
		)
		expect(await refused({ entrants: singles("Adam", "adam") })).toBe(
			"A player can be in a tournament only once.",
		)
		expect(await refused({ mode: "2v2" })).toBe(
			"In a 2v2 tournament everyone plays in a pair.",
		)
		expect(await refused({ entrants: singles("Adam") })).toContain("entrants")
		expect(await refused({ mode: "2v1" })).toContain("mode")
		expect(await refused({ name: " " })).toContain("name")
		expect(await refused({ name: "a".repeat(61) })).toBe(
			"A name can have at most 60 characters.",
		)
	})
})

describe("draw_pairs", () => {
	const names = ["Adam", "Bára", "Cyril", "Dana"]

	it("puts every player in exactly one pair", async () => {
		const { pairs } = await callTool<{ pairs: { name: string }[][] }>({
			token,
			name: "draw_pairs",
			args: { players: names },
		})

		expect(pairs.map((pair) => pair.length)).toEqual([2, 2])
		expect(
			pairs
				.flat()
				.map(({ name }) => name)
				.toSorted(),
		).toEqual(names)
	})

	it("refuses an odd number and a repeated player", async () => {
		const refused = (players: string[]) =>
			refusedTool({ token, name: "draw_pairs", args: { players } })

		expect(await refused([...names, "Eva"])).toBe(
			"5 players can't be split into pairs. Add one or leave one out.",
		)
		expect(await refused([...names.slice(1), "bara"])).toBe(
			"Bára is listed twice.",
		)
	})
})

describe("list_tournaments and get_tournament", () => {
	it("lists the newest first and shows one with what its next match needs", async () => {
		const { tournament } = await created({
			name: "K přehrání",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})

		const [newest] = await callTool<unknown[]>({
			token,
			name: "list_tournaments",
		})
		expect(newest).toEqual({
			id: tournament.id,
			name: "K přehrání",
			format: "round_robin",
			mode: "1v1",
			createdAt: tournament.createdAt,
			entrants: 2,
			finished: false,
			winner: null,
		})

		const { blue } = await playNext(tournament.id)
		const detail = await detailOf(tournament.id)
		expect(detail.tournament.finished).toBe(true)
		expect(detail.schedule.upcoming).toEqual([])
		expect(detail.standings[0]).toMatchObject({
			label: blue.label,
			points: 3,
		})
	})

	it("refuses an unknown id", async () => {
		expect(
			await refusedTool({
				token,
				name: "get_tournament",
				args: { tournamentId: "nope" },
			}),
		).toBe("This tournament doesn't exist.")
	})
})

describe("update_tournament", () => {
	it("renames and changes the format before the first match only", async () => {
		const { tournament } = await created({ name: "Starý název" })
		const update = {
			token,
			name: "update_tournament",
			args: { tournamentId: tournament.id, version: tournament.version },
		}

		const changed = await callTool<Detail>({
			...update,
			args: { ...update.args, newName: "Nový název", format: "round_robin" },
		})
		expect(changed.tournament).toMatchObject({
			name: "Nový název",
			format: "round_robin",
			version: 2,
		})

		await playNext(tournament.id)
		const args = { ...update.args, version: 2 }
		expect(
			await refusedTool({ ...update, args: { ...args, format: "knockout" } }),
		).toBe("The format can change only before the first match.")
		expect(
			(
				await callTool<Detail>({
					...update,
					args: { ...args, newName: "Rozehraný" },
				})
			).tournament.name,
		).toBe("Rozehraný")
	})

	it("refuses somebody else's tournament, a stale version and no change", async () => {
		const { tournament } = await created({ name: "Petrův" })
		const refused = (agent: string, args: Record<string, unknown>) =>
			refusedTool({
				token: agent,
				name: "update_tournament",
				args: { tournamentId: tournament.id, version: 1, ...args },
			})

		expect(await refused(otherToken, { newName: "Olžin" })).toBe(
			TOURNAMENT_ONLY,
		)
		expect(await refused(token, { newName: "Jiný", version: 7 })).toContain(
			STALE_VERSION,
		)
		expect(await refused(token, {})).toContain("newName or format")
	})
})

describe("delete_tournament", () => {
	it("deletes it, for its creator or an admin", async () => {
		const { tournament } = await created({ name: "Na smazání" })
		const args = { tournamentId: tournament.id }

		expect(
			await refusedTool({ token: otherToken, name: "delete_tournament", args }),
		).toBe(TOURNAMENT_ONLY)
		expect(
			await callTool({ token: adminToken, name: "delete_tournament", args }),
		).toEqual({ changeId: expect.any(String) })
		expect(await refusedTool({ token, name: "get_tournament", args })).toBe(
			"This tournament doesn't exist.",
		)
	})
})

describe("add_entrant and remove_entrant", () => {
	it("changes who plays before the bracket starts", async () => {
		const { tournament } = await created({ name: "Měníme" })
		const args = { tournamentId: tournament.id }

		const joined = await callTool<Detail & { entrantId: string }>({
			token,
			name: "add_entrant",
			args: { ...args, players: ["Eva"] },
		})
		expect(joined.entrantId).toBe(entrantOf(joined, "Eva"))

		const left = await callTool<Detail>({
			token,
			name: "remove_entrant",
			args: { ...args, entrantId: entrantOf(joined, "Adam") },
		})
		expect(labelsOf(left)).toEqual(["Bára", "Cyril", "Dana", "Eva"])
	})

	it("withdraws once the bracket started, and lets nobody new in", async () => {
		const { tournament } = await created({ name: "Skrečovaný" })
		const args = { tournamentId: tournament.id }
		await playNext(tournament.id)
		const before = await detailOf(tournament.id)

		const after = await callTool<Detail>({
			token,
			name: "remove_entrant",
			args: { ...args, entrantId: entrantOf(before, "Bára") },
		})
		expect(after.entrants.find(({ label }) => label === "Bára")).toMatchObject({
			removedAt: null,
			withdrawnAt: expect.any(String),
		})
		expect(after.bracket[1]).toMatchObject({
			winner: entrantOf(before, "Cyril"),
			walkover: true,
		})
		expect(
			await refusedTool({
				token,
				name: "add_entrant",
				args: { ...args, players: ["Eva"] },
			}),
		).toBe("The bracket has already started.")
	})

	it("refuses the last two, a player already in and somebody else's tournament", async () => {
		const detail = await created({
			name: "Dva",
			entrants: singles("Adam", "Bára"),
		})
		const args = { tournamentId: detail.tournament.id }

		expect(
			await refusedTool({
				token,
				name: "remove_entrant",
				args: { ...args, entrantId: entrantOf(detail, "Adam") },
			}),
		).toBe("A tournament needs at least two players or pairs.")
		expect(
			await refusedTool({
				token,
				name: "add_entrant",
				args: { ...args, players: ["Adam"] },
			}),
		).toBe("A player can be in a tournament only once.")
		expect(
			await refusedTool({
				token: otherToken,
				name: "add_entrant",
				args: { ...args, players: ["Eva"] },
			}),
		).toBe(TOURNAMENT_ONLY)
	})
})

describe("set_bracket_order", () => {
	it("seeds the bracket best first until its first match", async () => {
		const detail = await created({ name: "Nasazený" })
		const entrantIds = ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
			entrantOf(detail, label),
		)
		const order = {
			token,
			name: "set_bracket_order",
			args: { tournamentId: detail.tournament.id, entrantIds },
		}

		const { tournament, bracket } = await callTool<Detail>(order)
		expect(tournament.bracketOrder).toEqual(entrantIds)
		expect(
			bracket.filter(({ round }) => round === 1).map(({ a, b }) => [a, b]),
		).toEqual([
			[entrantIds[0], entrantIds[3]],
			[entrantIds[1], entrantIds[2]],
		])

		expect(await refusedTool({ ...order, token: otherToken })).toBe(
			TOURNAMENT_ONLY,
		)
		expect(
			await refusedTool({
				...order,
				args: { ...order.args, entrantIds: entrantIds.slice(1) },
			}),
		).toBe("The bracket must keep the same players.")
		await playNext(detail.tournament.id)
		expect(await refusedTool(order)).toBe("The bracket has already started.")
	})

	it("waits for the group to finish", async () => {
		const detail = await created({
			name: "Skupina napřed",
			format: "group_knockout",
			entrants: singles("Adam", "Bára"),
		})
		const order = {
			token,
			name: "set_bracket_order",
			args: {
				tournamentId: detail.tournament.id,
				entrantIds: detail.entrants.map(({ id }) => id),
			},
		}

		expect(await refusedTool(order)).toBe(
			"The bracket can be set only after the group.",
		)
		await playNext(detail.tournament.id)
		expect((await callTool<Detail>(order)).tournament.bracketOrder).toEqual(
			order.args.entrantIds,
		)
	})
})
