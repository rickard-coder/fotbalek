import { env } from "cloudflare:workers"
import { and, eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, entrant, match, player } from "../db/schema"
import { STALE_VERSION } from "../history/refuse-conflict"
import { IN_PLAY } from "../services/player-usage"

type Format = "round_robin" | "knockout" | "group_knockout"
type Side = { entrantId: string; label: string }
type Slot = {
	round: number
	slot: number
	a: string | null
	b: string | null
	winner: string | null
	matchId: string | null
	walkover: boolean
	scoreA: number | null
	scoreB: number | null
}

type Detail = {
	tournament: {
		id: string
		name: string
		format: Format
		mode: "1v1" | "2v2"
		bracketOrder: string[] | null
		version: number
		bracketStarted: boolean
		finished: boolean
		winner: string | null
	}
	entrants: {
		id: string
		label: string
		players: { id: string; name: string }[]
		seed: number
		removedAt: number | null
		withdrawnAt: number | null
	}[]
	standings: {
		entrantId: string
		label: string
		played: number
		won: number
		points: number
		goalsFor: number
	}[]
	schedule: {
		played: {
			matchId: string
			stage: "group" | "bracket"
			blue: Side
			orange: Side
			scoreBlue: number
			scoreOrange: number
		}[]
		upcoming: {
			stage: "group" | "bracket"
			round: number | null
			slot: number | null
			blue: Side
			orange: Side
			inProgress: boolean
			matchId: string | null
			paused: boolean
		}[]
	}
	bracket: Slot[]
	groupProgress: { played: number; total: number }
}

type CreateParams = {
	name: string
	format: Format
	mode?: "1v1" | "2v2" | "2v1"
	entrants: string[][]
	cookie?: string
}

type PlayParams = {
	tournamentId: string
	blue: string[]
	orange: string[]
	scoreBlue?: number
	scoreOrange?: number
}

const BRACKET_STANDS = "A later bracket match depends on this result."
const DOES_NOT_FIT = "These opponents have no match to play in this tournament."
const IN_PROGRESS = "This match is already being played."
const BRACKET_STARTED = "The bracket has already started."

const db = getDb(env)
let admin: { cookie: string; userId: string }
const ids: Record<string, string> = {}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	for (const name of [
		"Adam",
		"Bára",
		"Cyril",
		"Dana",
		"Eva",
		"Filip",
		"Hana",
		"Ivan",
	]) {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})
		const { id } = await response.json<{ id: string }>()
		ids[name.split(" ")[0]!] = id
	}
})

const send = (path: string, method: string, body?: unknown) =>
	apiRequest({ path, method, cookie: admin.cookie, body })

const playerIds = (names: string[]) => names.map((name) => ids[name]!)

const createTournament = ({
	name,
	format,
	mode = "1v1",
	entrants,
	cookie = admin.cookie,
}: CreateParams) =>
	apiRequest({
		path: "/api/tournaments",
		method: "POST",
		cookie,
		body: {
			name,
			format,
			mode,
			entrants: entrants.map((names) => ({ players: playerIds(names) })),
		},
	})

const created = async (params: CreateParams) => {
	const response = await createTournament(params)
	if (response.status !== 201) throw new Error(await response.text())
	return (await response.json<{ id: string }>()).id
}

const singles = (...names: string[]) => names.map((name) => [name])

const detailOf = async (id: string) => {
	const response = await apiRequest({ path: `/api/tournaments/${id}` })
	if (!response.ok) throw new Error(await response.text())
	return response.json<Detail>()
}

const entrantOf = (detail: Detail, label: string) =>
	detail.entrants.find((listed) => listed.label === label)!.id

const recordMatch = ({
	tournamentId,
	blue,
	orange,
	scoreBlue = 10,
	scoreOrange = 5,
}: PlayParams) =>
	send("/api/matches", "POST", {
		mode: blue.length === 2 ? "2v2" : "1v1",
		blue: playerIds(blue),
		orange: playerIds(orange),
		scoreBlue,
		scoreOrange,
		tournamentId,
	})

const played = async (params: PlayParams) => {
	const response = await recordMatch(params)
	if (response.status !== 201) throw new Error(await response.text())
	return (await response.json<{ id: string }>()).id
}

const recordedLoose = async (blue: string, orange: string) => {
	const response = await send("/api/matches", "POST", {
		mode: "1v1",
		blue: [ids[blue]],
		orange: [ids[orange]],
		scoreBlue: 10,
		scoreOrange: 6,
	})
	if (response.status !== 201) throw new Error(await response.text())
	return (await response.json<{ id: string }>()).id
}

type PlayGroupParams = {
	tournamentId: string
	ranking: string[]
	beforeEach?: () => Promise<void>
}

const playGroup = async ({
	tournamentId,
	ranking,
	beforeEach,
}: PlayGroupParams) => {
	const matchIds: Record<string, string> = {}
	for (const [index, winner] of ranking.entries()) {
		for (const loser of ranking.slice(index + 1)) {
			await beforeEach?.()
			matchIds[`${winner}-${loser}`] = await played({
				tournamentId,
				blue: [winner],
				orange: [loser],
			})
		}
	}
	return matchIds
}

const summariesOf = async (id: string) =>
	(
		await db
			.select({ summary: change.summary })
			.from(change)
			.where(and(eq(change.entity, "tournament"), eq(change.entityId, id)))
	).map((row) => row.summary)

const changeIdOf = async (summary: string) =>
	(await db
		.select({ id: change.id })
		.from(change)
		.where(eq(change.summary, summary))
		.get())!.id

const undo = (changeId: string) => send(`/api/history/${changeId}/undo`, "POST")

const matchChangeOf = async (matchId: string, action: string) =>
	(await db
		.select({ id: change.id })
		.from(change)
		.where(
			and(
				eq(change.entity, "match"),
				eq(change.entityId, matchId),
				eq(change.action, action),
			),
		)
		.get())!.id

const matchRow = (id: string) =>
	db.select().from(match).where(eq(match.id, id)).get()

const pairsOf = (detail: Detail) =>
	detail.schedule.upcoming.map(({ blue, orange }) =>
		[blue.label, orange.label].toSorted(),
	)

describe("create", () => {
	it("needs a signed-in user", async () => {
		const response = await createTournament({
			name: "Bez přihlášení",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
			cookie: "",
		})

		expect(response.status).toBe(401)
	})

	it("refuses a 2v2 entrant with one player", async () => {
		const response = await createTournament({
			name: "Dvojice",
			format: "round_robin",
			mode: "2v2",
			entrants: [["Adam", "Bára"], ["Cyril"]],
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "In a 2v2 tournament everyone plays in a pair.",
		})
	})

	it("refuses a 2 na 1 tournament", async () => {
		const response = await createTournament({
			name: "Handicap",
			format: "round_robin",
			mode: "2v1",
			entrants: [["Adam"], ["Cyril"]],
		})

		expect(response.status).toBe(400)
	})

	it("refuses fewer than two entrants", async () => {
		const response = await createTournament({
			name: "Samota",
			format: "round_robin",
			entrants: singles("Adam"),
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A tournament needs at least two players or pairs.",
		})
	})

	it.each([
		[
			"two entrants",
			[
				["Adam", "Bára"],
				["Adam", "Cyril"],
			],
		],
		[
			"one pair",
			[
				["Adam", "Adam"],
				["Bára", "Cyril"],
			],
		],
	])("refuses a player twice in %s", async (_, entrants) => {
		const response = await createTournament({
			name: "Dvakrát",
			format: "round_robin",
			mode: "2v2",
			entrants,
		})

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "A player can be in a tournament only once.",
		})
	})

	it("refuses a name longer than 60 characters, also on rename", async () => {
		const tooLong = await createTournament({
			name: "Pohár ".repeat(11),
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})
		const id = await created({
			name: `  ${"P".repeat(60)}  `,
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})
		const renamed = await send(`/api/tournaments/${id}`, "PATCH", {
			name: "Q".repeat(61),
			version: 1,
		})

		expect(tooLong.status).toBe(400)
		expect(await tooLong.json()).toEqual({
			message: "A name can have at most 60 characters.",
		})
		expect(renamed.status).toBe(400)
		expect(await renamed.json()).toEqual({
			message: "A name can have at most 60 characters.",
		})
	})

	it("refuses a name with nothing to see in it, also on rename", async () => {
		const invisible = "\u200B"
		const nameless = await createTournament({
			name: invisible,
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})
		const id = await created({
			name: "Viditelný",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})
		const renamed = await send(`/api/tournaments/${id}`, "PATCH", {
			name: invisible,
			version: 1,
		})

		for (const response of [nameless, renamed]) {
			expect(response.status).toBe(400)
			expect(await response.json()).toEqual({ message: "Enter a name." })
		}
	})

	it("seeds entrants in the given order, labels pairs and logs it", async () => {
		const id = await created({
			name: "Jarní pohár",
			format: "knockout",
			mode: "2v2",
			entrants: [
				["Cyril", "Dana"],
				["Adam", "Bára"],
			],
		})

		const detail = await detailOf(id)

		expect(detail.tournament).toMatchObject({
			id,
			name: "Jarní pohár",
			format: "knockout",
			mode: "2v2",
			version: 1,
			bracketStarted: false,
			finished: false,
			winner: null,
		})
		expect(
			detail.entrants.map(({ label, seed, players }) => ({
				label,
				seed,
				players: players.map((seated) => seated.id),
			})),
		).toEqual([
			{ label: "Cyril & Dana", seed: 1, players: playerIds(["Cyril", "Dana"]) },
			{ label: "Adam & Bára", seed: 2, players: playerIds(["Adam", "Bára"]) },
		])
		expect(await summariesOf(id)).toEqual(["Created tournament Jarní pohár"])
	})

	it("lists tournaments without a sign-in", async () => {
		const id = await created({
			name: "Seznam",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril"),
		})

		const response = await apiRequest({ path: "/api/tournaments" })

		expect(response.status).toBe(200)
		expect(await response.json()).toContainEqual({
			id,
			name: "Seznam",
			format: "round_robin",
			mode: "1v1",
			createdAt: expect.any(Number),
			entrants: 3,
			finished: false,
			winner: null,
		})
	})
})

describe("update", () => {
	it("renames, logs it, and undo restores the old name", async () => {
		const id = await created({
			name: "Zimní liga",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})

		const response = await send(`/api/tournaments/${id}`, "PATCH", {
			name: "Letní liga",
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await response.json()).toEqual({ id, version: 2 })
		expect(await summariesOf(id)).toContain(
			"Renamed tournament Zimní liga to Letní liga",
		)
		const undone = await undo(
			await changeIdOf("Renamed tournament Zimní liga to Letní liga"),
		)
		expect(undone.status).toBe(200)
		expect((await detailOf(id)).tournament).toMatchObject({
			name: "Zimní liga",
			version: 3,
		})
	})

	it("refuses a stale version", async () => {
		const id = await created({
			name: "Starý",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})

		const response = await send(`/api/tournaments/${id}`, "PATCH", {
			name: "Nový",
			version: 7,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: STALE_VERSION,
		})
	})

	it("changes the format before the first match and logs it", async () => {
		const id = await created({
			name: "Přestavba",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})

		const response = await send(`/api/tournaments/${id}`, "PATCH", {
			format: "knockout",
			version: 1,
		})

		expect(response.status).toBe(200)
		const detail = await detailOf(id)
		expect(detail.tournament.format).toBe("knockout")
		expect(detail.schedule.upcoming.map(({ stage }) => stage)).toEqual([
			"bracket",
			"bracket",
		])
		expect(await summariesOf(id)).toContain(
			"Tournament Přestavba: format changed to knockout",
		)
	})

	it("refuses a format change after the first played match", async () => {
		const id = await created({
			name: "Rozehraný",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril"),
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await send(`/api/tournaments/${id}`, "PATCH", {
			format: "knockout",
			version: 1,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The format can change only before the first match.",
		})
	})
})

describe("delete", () => {
	it("soft-deletes, logs it, and undo brings it back", async () => {
		const id = await created({
			name: "Omyl",
			format: "round_robin",
			entrants: singles("Adam", "Bára"),
		})

		const response = await send(`/api/tournaments/${id}`, "DELETE")

		expect(response.status).toBe(200)
		expect((await apiRequest({ path: `/api/tournaments/${id}` })).status).toBe(
			404,
		)
		expect(await summariesOf(id)).toContain("Deleted tournament Omyl")
		const undone = await undo(await changeIdOf("Deleted tournament Omyl"))
		expect(undone.status).toBe(200)
		expect((await detailOf(id)).tournament.name).toBe("Omyl")
	})
})

describe("group stage", () => {
	it("adds an entrant mid-group with their pairings in upcoming", async () => {
		const id = await created({
			name: "Přistoupení",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril"),
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await send(`/api/tournaments/${id}/entrants`, "POST", {
			players: [ids.Dana],
		})

		expect(response.status).toBe(201)
		const detail = await detailOf(id)
		expect(detail.groupProgress).toEqual({ played: 1, total: 6 })
		expect(pairsOf(detail)).toEqual(
			expect.arrayContaining([
				["Adam", "Dana"],
				["Bára", "Dana"],
				["Cyril", "Dana"],
			]),
		)
		expect(pairsOf(detail)).toHaveLength(5)
		expect(await summariesOf(id)).toContain(
			"Tournament Přistoupení: added Dana",
		)
	})

	it("drops a removed entrant's pairings and keeps their played matches for the others", async () => {
		const id = await created({
			name: "Odstoupení",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		await played({
			tournamentId: id,
			blue: ["Adam"],
			orange: ["Dana"],
			scoreOrange: 3,
		})
		const dana = entrantOf(await detailOf(id), "Dana")

		const response = await send(
			`/api/tournaments/${id}/entrants/${dana}`,
			"DELETE",
		)

		expect(response.status).toBe(200)
		const detail = await detailOf(id)
		expect(pairsOf(detail).flat()).not.toContain("Dana")
		expect(detail.standings.map(({ label }) => label)).not.toContain("Dana")
		expect(detail.standings[0]).toMatchObject({
			label: "Adam",
			played: 1,
			won: 1,
			points: 3,
			goalsFor: 10,
		})
		expect(detail.groupProgress).toEqual({ played: 0, total: 3 })
		expect(
			await db.select().from(entrant).where(eq(entrant.id, dana)).get(),
		).toMatchObject({ removedAt: expect.any(Number), withdrawnAt: null })
		expect(await summariesOf(id)).toContain(
			"Tournament Odstoupení: removed Dana",
		)
	})

	it("opens the bracket of the group's top four once the group is complete", async () => {
		const id = await created({
			name: "Skupina",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana", "Eva"),
		})
		await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana", "Eva"],
			beforeEach: async () => {
				const before = await detailOf(id)
				expect(
					before.schedule.upcoming.map(({ stage }) => stage),
				).not.toContain("bracket")
			},
		})

		const detail = await detailOf(id)

		expect(detail.groupProgress).toEqual({ played: 10, total: 10 })
		expect(
			detail.schedule.upcoming.map(({ stage, round, slot, blue, orange }) => ({
				stage,
				round,
				slot,
				pair: [blue.label, orange.label],
			})),
		).toEqual([
			{ stage: "bracket", round: 1, slot: 0, pair: ["Adam", "Dana"] },
			{ stage: "bracket", round: 1, slot: 1, pair: ["Bára", "Cyril"] },
		])
	})

	it("keeps a started bracket open when a group match that seeds nothing is deleted", async () => {
		const id = await created({
			name: "Otevřený pavouk",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana", "Eva"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana", "Eva"],
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })

		const response = await send(`/api/matches/${group["Adam-Eva"]}`, "DELETE")

		expect(response.status).toBe(200)
		const detail = await detailOf(id)
		expect(detail.groupProgress).toEqual({ played: 9, total: 10 })
		expect(
			detail.schedule.upcoming.map(({ stage, blue, orange }) => ({
				stage,
				pair: [blue.label, orange.label].toSorted(),
			})),
		).toEqual([
			{ stage: "group", pair: ["Adam", "Eva"] },
			{ stage: "bracket", pair: ["Bára", "Cyril"] },
		])
	})
})

describe("bracket", () => {
	it("shows each slot's score oriented to its a and b sides", async () => {
		const id = await created({
			name: "Skóre v pavouku",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const semi = await played({
			tournamentId: id,
			blue: ["Dana"],
			orange: ["Adam"],
			scoreBlue: 6,
			scoreOrange: 10,
		})
		await send(
			`/api/tournaments/${id}/entrants/${entrantOf(await detailOf(id), "Cyril")}`,
			"DELETE",
		)

		const { bracket, entrants } = await detailOf(id)

		const adam = entrants.find(({ label }) => label === "Adam")!.id
		expect(bracket).toEqual([
			expect.objectContaining({
				round: 1,
				slot: 0,
				a: adam,
				matchId: semi,
				scoreA: 10,
				scoreB: 6,
			}),
			expect.objectContaining({
				round: 1,
				slot: 1,
				walkover: true,
				scoreA: null,
				scoreB: null,
			}),
			expect.objectContaining({
				round: 2,
				slot: 0,
				matchId: null,
				scoreA: null,
				scoreB: null,
			}),
		])
	})

	it("gives a walkover when an entrant leaves after the bracket started", async () => {
		const id = await created({
			name: "Skreč",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })
		const before = await detailOf(id)
		const bara = entrantOf(before, "Bára")
		const cyril = entrantOf(before, "Cyril")

		const response = await send(
			`/api/tournaments/${id}/entrants/${bara}`,
			"DELETE",
		)

		expect(response.status).toBe(200)
		expect(
			await db.select().from(entrant).where(eq(entrant.id, bara)).get(),
		).toMatchObject({ withdrawnAt: expect.any(Number), removedAt: null })
		const detail = await detailOf(id)
		expect(detail.bracket[1]).toMatchObject({
			round: 1,
			slot: 1,
			winner: cyril,
			walkover: true,
		})
		expect(pairsOf(detail)).toEqual([["Adam", "Cyril"]])
		expect(await summariesOf(id)).toContain("Tournament Skreč: removed Bára")
	})

	it("refuses a new entrant once the bracket started", async () => {
		const id = await created({
			name: "Pozdě",
			format: "knockout",
			entrants: singles("Adam", "Bára"),
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await send(`/api/tournaments/${id}/entrants`, "POST", {
			players: [ids.Cyril],
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STARTED })
	})

	it("sets the bracket order by hand until the first bracket match", async () => {
		const id = await created({
			name: "Ruční pavouk",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const before = await detailOf(id)
		const order = ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
			entrantOf(before, label),
		)

		const response = await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: order,
		})

		expect(response.status).toBe(200)
		const detail = await detailOf(id)
		expect(pairsOf(detail)).toEqual([
			["Adam", "Dana"],
			["Bára", "Cyril"],
		])
		expect(detail.bracket[0]).toMatchObject({ a: order[0], b: order[3] })
		expect(await summariesOf(id)).toContain(
			"Tournament Ruční pavouk: changed bracket order",
		)

		await played({ tournamentId: id, blue: ["Dana"], orange: ["Adam"] })
		const refused = await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: order.toReversed(),
		})

		expect(refused.status).toBe(409)
		expect(await refused.json()).toEqual({ message: BRACKET_STARTED })
	})
})

describe("stale bracket order", () => {
	it("clears a manual order once an edit changes who is in the top four", async () => {
		const id = await created({
			name: "Zastaralý pavouk",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana", "Eva"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana", "Eva"],
		})
		const before = await detailOf(id)
		const order = ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
			entrantOf(before, label),
		)
		await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: order,
		})

		const harmless = await send(`/api/matches/${group["Adam-Bára"]}`, "PATCH", {
			scoreOrange: 8,
			version: 1,
		})
		const kept = await detailOf(id)
		const flipped = await send(`/api/matches/${group["Dana-Eva"]}`, "PATCH", {
			scoreBlue: 3,
			scoreOrange: 10,
			version: 1,
		})

		expect(harmless.status).toBe(200)
		expect(kept.tournament).toMatchObject({ bracketOrder: order, version: 2 })
		expect(flipped.status).toBe(200)
		const detail = await detailOf(id)
		expect(detail.tournament).toMatchObject({ bracketOrder: null, version: 3 })
		expect(pairsOf(detail)).toEqual([
			["Adam", "Eva"],
			["Bára", "Cyril"],
		])
		const logged = await db
			.select({ summary: change.summary })
			.from(change)
			.where(
				and(
					eq(change.entity, "match"),
					eq(change.entityId, group["Dana-Eva"]!),
					eq(change.action, "update"),
				),
			)
			.get()
		expect(logged!.summary).toBe(
			"Edited match Dana 3:10 Eva (10:5 → 3:10); tournament Zastaralý pavouk: bracket order reset",
		)
	})
})

describe("bracket result guard", () => {
	it("refuses flipping or deleting a semi-final after the final was played", async () => {
		const id = await created({
			name: "Finále",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const semi = await played({
			tournamentId: id,
			blue: ["Adam"],
			orange: ["Dana"],
		})
		await played({ tournamentId: id, blue: ["Bára"], orange: ["Cyril"] })
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const scoreKept = await send(`/api/matches/${semi}`, "PATCH", {
			scoreOrange: 8,
			version: 1,
		})
		const flipped = await send(`/api/matches/${semi}`, "PATCH", {
			scoreBlue: 4,
			scoreOrange: 10,
			version: 2,
		})

		const deleted = await send(`/api/matches/${semi}`, "DELETE")

		expect(scoreKept.status).toBe(200)
		expect(flipped.status).toBe(409)
		expect(await flipped.json()).toEqual({ message: BRACKET_STANDS })
		expect(deleted.status).toBe(409)
		expect(await deleted.json()).toEqual({ message: BRACKET_STANDS })
		expect(await matchRow(semi)).toMatchObject({
			scoreBlue: 10,
			scoreOrange: 8,
		})
		expect((await detailOf(id)).tournament.finished).toBe(true)
	})

	it("refuses a group result that would change a manual bracket's top four", async () => {
		const id = await created({
			name: "Ruční přeskupení",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana", "Eva"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana", "Eva"],
		})
		const before = await detailOf(id)
		await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
				entrantOf(before, label),
			),
		})
		await played({ tournamentId: id, blue: ["Dana"], orange: ["Adam"] })

		const response = await send(`/api/matches/${group["Dana-Eva"]}`, "PATCH", {
			scoreBlue: 3,
			scoreOrange: 10,
			version: 1,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STANDS })
	})

	it("refuses a group result that would reseed a started bracket", async () => {
		const id = await created({
			name: "Přeskupení",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana"],
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })

		const response = await send(`/api/matches/${group["Adam-Dana"]}`, "PATCH", {
			scoreBlue: 2,
			scoreOrange: 10,
			version: 1,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STANDS })
	})
})

describe("matches in a tournament", () => {
	it("starts a pairing live, flags it in progress and counts it once finished", async () => {
		const id = await created({
			name: "Hrát",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		const before = await detailOf(id)
		const pairing = before.schedule.upcoming.find(
			({ blue, orange }) =>
				[blue.label, orange.label].toSorted().join() === "Eva,Filip",
		)!
		const eva = entrantOf(before, "Eva")

		const response = await send("/api/live", "POST", {
			mode: "1v1",
			blue: playerIds([pairing.blue.label]),
			orange: playerIds([pairing.orange.label]),
			tournamentId: id,
			blueEntrantId: pairing.blue.entrantId,
			orangeEntrantId: pairing.orange.entrantId,
		})

		expect(response.status).toBe(201)
		const live = await response.json<{ id: string }>()
		expect(await matchRow(live.id)).toMatchObject({
			tournamentId: id,
			stage: "group",
			bracketRound: null,
			bracketSlot: null,
			blueEntrantId: pairing.blue.entrantId,
			orangeEntrantId: pairing.orange.entrantId,
		})
		const inProgress = async () =>
			(await detailOf(id)).schedule.upcoming
				.filter((open) => open.inProgress)
				.map(({ matchId, paused }) => ({ matchId, paused }))
		expect(await inProgress()).toEqual([{ matchId: live.id, paused: false }])
		await send(`/api/live/${live.id}/pause`, "POST")
		expect(await inProgress()).toEqual([{ matchId: live.id, paused: true }])
		await send(`/api/live/${live.id}/resume`, "POST")
		const side = pairing.blue.entrantId === eva ? "blue" : "orange"
		for (let goal = 0; goal < 10; goal++) {
			await send(`/api/live/${live.id}/goal`, "POST", { side })
		}
		const after = await detailOf(id)
		expect(after.standings[0]).toMatchObject({ label: "Eva", won: 1 })
		expect(after.schedule.played.map(({ matchId }) => matchId)).toEqual([
			live.id,
		])
		expect(after.schedule.upcoming).toHaveLength(2)
	})

	it("derives the bracket slot of a live match and refuses a second one", async () => {
		const id = await created({
			name: "Hrát pavouk",
			format: "knockout",
			entrants: singles("Eva", "Filip", "Hana", "Ivan"),
		})
		const [, second] = (await detailOf(id)).schedule.upcoming
		const start = () =>
			send("/api/live", "POST", {
				mode: "1v1",
				blue: playerIds([second!.blue.label]),
				orange: playerIds([second!.orange.label]),
				tournamentId: id,
				blueEntrantId: second!.blue.entrantId,
				orangeEntrantId: second!.orange.entrantId,
			})

		const response = await start()
		expect(response.status).toBe(201)
		const live = await response.json<{ id: string }>()
		await send(`/api/live/${live.id}/pause`, "POST")
		const again = await start()

		expect(await matchRow(live.id)).toMatchObject({
			stage: "bracket",
			bracketRound: 1,
			bracketSlot: 1,
		})
		expect(again.status).toBe(409)
		expect(await again.json()).toEqual({ message: IN_PROGRESS })
	})

	it("says who won once the last match is over, here and in the list", async () => {
		const id = await created({
			name: "Vítěz",
			format: "round_robin",
			entrants: singles("Eva", "Filip"),
		})
		const winners = async () => {
			const listed = await (
				await apiRequest({ path: "/api/tournaments" })
			).json<{ id: string; winner: string | null }[]>()
			return [
				(await detailOf(id)).tournament.winner,
				listed.find((row) => row.id === id)!.winner,
			]
		}

		expect(await winners()).toEqual([null, null])
		await played({ tournamentId: id, blue: ["Eva"], orange: ["Filip"] })
		expect(await winners()).toEqual(["Eva", "Eva"])
	})

	it("refuses recording a pairing that waits paused, by its own words", async () => {
		const id = await created({
			name: "Přerušený",
			format: "round_robin",
			entrants: singles("Eva", "Filip"),
		})
		const started = await send("/api/live", "POST", {
			mode: "1v1",
			blue: [ids.Eva],
			orange: [ids.Filip],
			tournamentId: id,
		})
		const live = await started.json<{ id: string }>()
		await send(`/api/live/${live.id}/pause`, "POST")

		const response = await recordMatch({
			tournamentId: id,
			blue: ["Eva"],
			orange: ["Filip"],
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: IN_PROGRESS })
		await send(`/api/live/${live.id}/cancel`, "POST")
	})

	it("refuses entrants on the wrong sides", async () => {
		const id = await created({
			name: "Strany",
			format: "round_robin",
			entrants: singles("Eva", "Filip"),
		})
		const detail = await detailOf(id)

		const response = await send("/api/live", "POST", {
			mode: "1v1",
			blue: [ids.Eva],
			orange: [ids.Filip],
			tournamentId: id,
			blueEntrantId: entrantOf(detail, "Filip"),
			orangeEntrantId: entrantOf(detail, "Eva"),
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: DOES_NOT_FIT })
	})

	it("refuses a pairing that was already played", async () => {
		const id = await created({
			name: "Odehráno",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		await played({ tournamentId: id, blue: ["Eva"], orange: ["Filip"] })

		const response = await recordMatch({
			tournamentId: id,
			blue: ["Filip"],
			orange: ["Eva"],
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: DOES_NOT_FIT })
	})

	it("assigns a recorded match to the pending pairing of its players", async () => {
		const id = await created({
			name: "Přiřazení",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		const detail = await detailOf(id)
		const loose = await recordedLoose("Filip", "Eva")

		const response = await send(`/api/matches/${loose}`, "PATCH", {
			tournamentId: id,
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await matchRow(loose)).toMatchObject({
			tournamentId: id,
			stage: "group",
			blueEntrantId: entrantOf(detail, "Filip"),
			orangeEntrantId: entrantOf(detail, "Eva"),
		})
		expect((await detailOf(id)).groupProgress).toEqual({ played: 1, total: 3 })
	})

	it("takes a group match out of its tournament", async () => {
		const id = await created({
			name: "Odebraný zápas",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		const match = await played({
			tournamentId: id,
			blue: ["Eva"],
			orange: ["Filip"],
		})

		const response = await send(`/api/matches/${match}`, "PATCH", {
			tournamentId: null,
			version: 1,
		})

		expect(response.status).toBe(200)
		expect(await matchRow(match)).toMatchObject({
			tournamentId: null,
			stage: null,
			bracketRound: null,
			bracketSlot: null,
			blueEntrantId: null,
			orangeEntrantId: null,
		})
		expect((await detailOf(id)).groupProgress).toEqual({ played: 0, total: 3 })
	})

	it("refuses taking out a semi-final the final stands on", async () => {
		const id = await created({
			name: "Neodebratelné",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const semi = await played({
			tournamentId: id,
			blue: ["Adam"],
			orange: ["Dana"],
		})
		await played({ tournamentId: id, blue: ["Bára"], orange: ["Cyril"] })
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await send(`/api/matches/${semi}`, "PATCH", {
			tournamentId: null,
			version: 1,
		})

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STANDS })
		expect(await matchRow(semi)).toMatchObject({ tournamentId: id })
	})

	it("refuses to assign a match no pending pairing fits", async () => {
		const id = await created({
			name: "Nepasuje",
			format: "round_robin",
			entrants: singles("Eva", "Filip"),
		})
		await played({ tournamentId: id, blue: ["Eva"], orange: ["Filip"] })
		const rematch = await recordedLoose("Eva", "Filip")
		const stranger = await recordedLoose("Eva", "Ivan")

		for (const matchId of [rematch, stranger]) {
			const response = await send(`/api/matches/${matchId}`, "PATCH", {
				tournamentId: id,
				version: 1,
			})

			expect(response.status).toBe(409)
			expect(await response.json()).toEqual({ message: DOES_NOT_FIT })
			expect(await matchRow(matchId)).toMatchObject({ tournamentId: null })
		}
	})
})

describe("undo", () => {
	it("refuses undoing a semi-final edit that would flip a winner the final stands on", async () => {
		const id = await created({
			name: "Vrácené finále",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const semi = await played({
			tournamentId: id,
			blue: ["Adam"],
			orange: ["Dana"],
			scoreBlue: 5,
			scoreOrange: 10,
		})
		const flipped = await send(`/api/matches/${semi}`, "PATCH", {
			scoreBlue: 10,
			scoreOrange: 5,
			version: 1,
		})
		await played({ tournamentId: id, blue: ["Bára"], orange: ["Cyril"] })
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const flipUndone = await undo(await matchChangeOf(semi, "update"))
		await send(`/api/matches/${semi}`, "PATCH", { scoreOrange: 7, version: 2 })
		const [, keepChange] = await db
			.select({ id: change.id })
			.from(change)
			.where(
				and(
					eq(change.entity, "match"),
					eq(change.entityId, semi),
					eq(change.action, "update"),
				),
			)
			.orderBy(change.at)
		const keptUndone = await undo(keepChange!.id)

		expect(flipped.status).toBe(200)
		expect(flipUndone.status).toBe(409)
		expect(await flipUndone.json()).toEqual({ message: BRACKET_STANDS })
		expect(keptUndone.status).toBe(200)
		expect(await matchRow(semi)).toMatchObject({
			scoreBlue: 10,
			scoreOrange: 5,
		})
	})

	it("refuses undoing the record of a semi-final the final stands on", async () => {
		const id = await created({
			name: "Vrácený zápis",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const semi = await played({
			tournamentId: id,
			blue: ["Adam"],
			orange: ["Dana"],
		})
		await played({ tournamentId: id, blue: ["Bára"], orange: ["Cyril"] })
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await undo(await matchChangeOf(semi, "create"))

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STANDS })
		expect(await matchRow(semi)).toMatchObject({ deletedAt: null })
	})

	it("refuses undoing a group result that would reseed a started bracket", async () => {
		const id = await created({
			name: "Vrácená skupina",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana"],
		})
		await send(`/api/matches/${group["Cyril-Dana"]}`, "PATCH", {
			scoreBlue: 4,
			scoreOrange: 10,
			version: 1,
		})
		expect(pairsOf(await detailOf(id))).toEqual([
			["Adam", "Cyril"],
			["Bára", "Dana"],
		])
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Cyril"] })

		const response = await undo(
			await matchChangeOf(group["Cyril-Dana"]!, "update"),
		)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STANDS })
	})

	it("refuses restoring a deleted match whose pairing was played again", async () => {
		const id = await created({
			name: "Vrácené smazání",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		const first = await played({
			tournamentId: id,
			blue: ["Eva"],
			orange: ["Filip"],
		})
		const { changeId } = await (
			await send(`/api/matches/${first}`, "DELETE")
		).json<{ changeId: string }>()
		await played({ tournamentId: id, blue: ["Filip"], orange: ["Eva"] })

		const response = await undo(changeId)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: DOES_NOT_FIT })
		expect(await matchRow(first)).toMatchObject({
			deletedAt: expect.any(Number),
		})
	})

	it("restores a deleted match whose pairing is still open", async () => {
		const id = await created({
			name: "Obnovené smazání",
			format: "round_robin",
			entrants: singles("Eva", "Filip", "Hana"),
		})
		const first = await played({
			tournamentId: id,
			blue: ["Eva"],
			orange: ["Filip"],
		})
		const { changeId } = await (
			await send(`/api/matches/${first}`, "DELETE")
		).json<{ changeId: string }>()

		const response = await undo(changeId)

		expect(response.status).toBe(200)
		expect((await detailOf(id)).groupProgress).toEqual({ played: 1, total: 3 })
	})
})

describe("undoing tournament changes", () => {
	const tournamentChangeOf = async (id: string, action: string) =>
		(await db
			.select({ id: change.id })
			.from(change)
			.where(
				and(
					eq(change.entity, "tournament"),
					eq(change.entityId, id),
					eq(change.action, action),
				),
			)
			.get())!.id

	it("refuses undoing a format change once a match was played", async () => {
		const id = await created({
			name: "Vrácený formát",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		await send(`/api/tournaments/${id}`, "PATCH", {
			format: "knockout",
			version: 1,
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })

		const response = await undo(await tournamentChangeOf(id, "update"))

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The format can change only before the first match.",
		})
		expect((await detailOf(id)).tournament.format).toBe("knockout")
	})

	it("refuses undoing a bracket order once the bracket started", async () => {
		const id = await created({
			name: "Vrácené pořadí",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		const before = await detailOf(id)
		await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
				entrantOf(before, label),
			),
		})
		await played({ tournamentId: id, blue: ["Dana"], orange: ["Adam"] })

		const response = await undo(await tournamentChangeOf(id, "bracket-order"))

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STARTED })
	})

	it("refuses undoing an added entrant once the bracket started", async () => {
		const id = await created({
			name: "Vrácený přírůstek",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril"),
		})
		await send(`/api/tournaments/${id}/entrants`, "POST", {
			players: [ids.Dana],
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })

		const response = await undo(await tournamentChangeOf(id, "add-entrant"))

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STARTED })
		expect((await detailOf(id)).entrants).toHaveLength(4)
	})

	it("refuses undoing a withdrawal once the bracket started", async () => {
		const id = await created({
			name: "Vrácená skreč",
			format: "knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana"),
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Dana"] })
		await send(
			`/api/tournaments/${id}/entrants/${entrantOf(await detailOf(id), "Bára")}`,
			"DELETE",
		)

		const response = await undo(await tournamentChangeOf(id, "remove-entrant"))

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: BRACKET_STARTED })
	})

	it("drops a restored manual order that no longer matches the top four", async () => {
		const id = await created({
			name: "Zastaralé obnovení",
			format: "group_knockout",
			entrants: singles("Adam", "Bára", "Cyril", "Dana", "Eva"),
		})
		const group = await playGroup({
			tournamentId: id,
			ranking: ["Adam", "Bára", "Cyril", "Dana", "Eva"],
		})
		const before = await detailOf(id)
		await send(`/api/tournaments/${id}/bracket-order`, "PUT", {
			entrantIds: ["Dana", "Cyril", "Bára", "Adam"].map((label) =>
				entrantOf(before, label),
			),
		})
		await send(
			`/api/tournaments/${id}/entrants/${entrantOf(before, "Bára")}`,
			"DELETE",
		)
		await send(`/api/matches/${group["Dana-Eva"]}`, "PATCH", {
			scoreBlue: 3,
			scoreOrange: 10,
			version: 1,
		})

		const response = await undo(await tournamentChangeOf(id, "remove-entrant"))

		expect(response.status).toBe(200)
		const detail = await detailOf(id)
		expect(detail.tournament.bracketOrder).toBeNull()
		expect(pairsOf(detail)).toEqual([
			["Adam", "Eva"],
			["Bára", "Cyril"],
		])
	})

	it("undoes an added entrant during the group stage", async () => {
		const id = await created({
			name: "Vrácený ve skupině",
			format: "round_robin",
			entrants: singles("Adam", "Bára", "Cyril"),
		})
		await send(`/api/tournaments/${id}/entrants`, "POST", {
			players: [ids.Dana],
		})
		await played({ tournamentId: id, blue: ["Adam"], orange: ["Bára"] })

		const response = await undo(await tournamentChangeOf(id, "add-entrant"))

		expect(response.status).toBe(200)
		expect(pairsOf(await detailOf(id)).flat()).not.toContain("Dana")
	})
})

describe("restore", () => {
	it("refuses restoring a deleted tournament whose entrant was deleted since", async () => {
		const [gone, stays] = await Promise.all(
			["Zmizelý", "Zbylý"].map(async (name) => {
				const response = await send("/api/players", "POST", { name })
				return (await response.json<{ id: string }>()).id
			}),
		)
		const response = await send("/api/tournaments", "POST", {
			name: "Ztracený pohár",
			format: "round_robin",
			mode: "1v1",
			entrants: [{ players: [gone] }, { players: [stays] }],
		})
		const { id } = await response.json<{ id: string }>()
		const { changeId } = await (
			await send(`/api/tournaments/${id}`, "DELETE")
		).json<{ changeId: string }>()
		const deleted = await send(`/api/players/${gone}`, "DELETE")

		const restored = await undo(changeId)

		expect(deleted.status).toBe(200)
		expect(restored.status).toBe(409)
		expect(await restored.json()).toEqual({
			message: "A player from this match has been deleted.",
		})
		expect((await apiRequest({ path: `/api/tournaments/${id}` })).status).toBe(
			404,
		)
	})
})

describe("player guard", () => {
	it("hides a player whose tournament is finished and blocks one still running", async () => {
		const names = ["Konečný", "Vítězný", "Běžící"]
		const [finisher, winner, runner] = await Promise.all(
			names.map(async (name) => {
				const response = await send("/api/players", "POST", { name })
				return (await response.json<{ id: string }>()).id
			}),
		)
		const create = (name: string, entrants: string[]) =>
			send("/api/tournaments", "POST", {
				name,
				format: "round_robin",
				mode: "1v1",
				entrants: entrants.map((id) => ({ players: [id] })),
			})
		const done = await (await create("Hotovo", [finisher!, winner!])).json<{
			id: string
		}>()
		await create("Běží", [runner!, winner!, ids.Ivan!])
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [winner],
			orange: [finisher],
			scoreBlue: 10,
			scoreOrange: 4,
			tournamentId: done.id,
		})

		const hidden = await send(`/api/players/${finisher}`, "DELETE")
		const blocked = await send(`/api/players/${runner}`, "DELETE")

		expect((await detailOf(done.id)).tournament.finished).toBe(true)
		expect(hidden.status).toBe(200)
		expect(
			await db.select().from(player).where(eq(player.id, finisher!)).get(),
		).toMatchObject({ hiddenAt: expect.any(Number), deletedAt: null })
		expect(blocked.status).toBe(409)
		expect(await blocked.json()).toEqual({ message: IN_PLAY })
	})
})
