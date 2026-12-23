import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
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
import { getDb } from "../../db/get-db"
import { matchPlayer } from "../../db/schema"

type Side = "blue" | "orange"
type Seat = { id: string; name: string; role: "defense" | "attack" | null }
type Match = {
	id: string
	mode: string
	version: number
	scoreBlue: number
	scoreOrange: number
	playedAt: string
	createdAt: string
	durationMs: number | null
	tournamentId: string | null
	blue: Seat[]
	orange: Seat[]
	roleSwaps: { side: Side; scoreBlue: number; scoreOrange: number }[]
	ratingChange: { blue: number; orange: number } | null
}
type Page = { matches: Match[]; olderThan: Record<string, string> | null }

let member: Awaited<ReturnType<typeof signInMember>>
let admin: Awaited<ReturnType<typeof signInAdmin>>
let token: string
let strangerToken: string

const namesOf = (seats: Seat[]) => seats.map(({ name }) => name)
const record = (args: Record<string, unknown>) =>
	callTool<Match>({ token, name: "record_match", args })

const DUEL = {
	blue: ["Petr"],
	orange: ["Jana Malá"],
	scoreBlue: 10,
	scoreOrange: 7,
}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	const stranger = await signInMember({
		adminCookie: admin.cookie,
		name: "Cizinec",
	})
	for (const name of ["Jana Malá", "Eva", "Adam"]) {
		const response = await apiRequest({
			path: "/api/players",
			method: "POST",
			cookie: admin.cookie,
			body: { name },
		})
		expect(response.status).toBe(201)
	}
	token = await connectAgent({ cookie: member.cookie })
	strangerToken = await connectAgent({ cookie: stranger.cookie })
})

describe("record_match", () => {
	it("logs a 2v2 by names and says what was logged", async () => {
		const match = await record({
			blue: ["Petr", "Adam"],
			orange: ["jana", "Eva"],
			scoreBlue: 10,
			scoreOrange: 7,
			durationMinutes: 12,
			// Given out of order on purpose.
			roleSwaps: [
				{ side: "orange", scoreBlue: 6, scoreOrange: 5 },
				{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
			],
		})

		expect(match).toMatchObject({
			id: expect.any(String),
			mode: "2v2",
			version: 1,
			scoreBlue: 10,
			scoreOrange: 7,
			durationMs: 720_000,
			tournamentId: null,
			// 32 × ln 4 × 0.5 between four new players.
			ratingChange: { blue: 22, orange: -22 },
			roleSwaps: [
				{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
				{ side: "orange", scoreBlue: 6, scoreOrange: 5 },
			],
		})
		expect(match.blue.map(({ name, role }) => [name, role])).toEqual([
			["Petr", "defense"],
			["Adam", "attack"],
		])
		expect(namesOf(match.orange)).toEqual(["Jana Malá", "Eva"])
	})

	it("takes the mode from the sides and the time it was played", async () => {
		const playedAt = new Date(Date.now() - 3_600_000).toISOString()
		const match = await record({
			blue: ["Petr", "Adam"],
			orange: ["Eva"],
			scoreBlue: 12,
			scoreOrange: 10,
			playedAt,
		})

		expect(match).toMatchObject({
			mode: "2v1",
			playedAt,
			ratingChange: { blue: expect.any(Number) },
		})
	})

	it.each([
		[{ scoreBlue: 10, scoreOrange: 9 }, "You have to win by 2 goals."],
		[{ orange: ["Karel"] }, 'No player called "Karel"'],
		[{ orange: ["Petr"] }, "A player can't play for both teams."],
		[{ blue: ["Petr", "Eva", "Adam"] }, "blue"],
		[{ scoreBlue: 10.5 }, "scoreBlue"],
		[{ playedAt: "yesterday" }, "playedAt"],
		[{ tournament: "Vánoce" }, "tournament"],
	])("refuses %j", async (change, message) => {
		expect(
			await refusedTool({
				token,
				name: "record_match",
				args: { ...DUEL, ...change },
			}),
		).toContain(message)
	})
})

describe("list_matches and get_match", () => {
	it("pages from the newest to the oldest", async () => {
		const logged = [await record(DUEL), await record(DUEL)]
		const first = await callTool<Page>({
			token,
			name: "list_matches",
			args: { mode: "1v1", limit: 1 },
		})
		const second = await callTool<Page>({
			token,
			name: "list_matches",
			args: { mode: "1v1", limit: 1, olderThan: first.olderThan },
		})

		expect(first.matches.map(({ id }) => id)).toEqual([logged[1]!.id])
		expect(second.matches.map(({ id }) => id)).toEqual([logged[0]!.id])
		expect(second.olderThan).toBeNull()
		// The null of the last page must not open the first one again.
		expect(
			await refusedTool({
				token,
				name: "list_matches",
				args: { olderThan: null },
			}),
		).toContain("olderThan")
	})

	it("reads one match", async () => {
		const logged = await record(DUEL)

		expect(
			await callTool({
				token,
				name: "get_match",
				args: { matchId: logged.id },
			}),
		).toEqual(logged)
	})
})

describe("edit_match", () => {
	it("changes only what is given", async () => {
		const { id, version } = await record({ ...DUEL, durationMinutes: 5 })
		const edited = await callTool<Match>({
			token,
			name: "edit_match",
			args: { matchId: id, version, scoreOrange: 3, durationMinutes: null },
		})

		expect(edited).toMatchObject({
			version: 2,
			mode: "1v1",
			scoreBlue: 10,
			scoreOrange: 3,
			durationMs: null,
		})
		expect(namesOf(edited.orange)).toEqual(["Jana Malá"])
	})

	it("follows a new lineup with the mode and drops a lost pair's swaps", async () => {
		const swaps = [
			{ side: "blue", scoreBlue: 3, scoreOrange: 2 },
			{ side: "orange", scoreBlue: 6, scoreOrange: 5 },
		]
		const { id, version } = await record({
			...DUEL,
			blue: ["Petr", "Adam"],
			orange: ["Jana", "Eva"],
			roleSwaps: swaps,
		})
		const edited = await callTool<Match>({
			token,
			name: "edit_match",
			args: { matchId: id, version, orange: ["Eva"] },
		})

		expect(edited).toMatchObject({ mode: "2v1", roleSwaps: [swaps[0]] })
		expect(namesOf(edited.blue)).toEqual(["Petr", "Adam"])
	})

	it("keeps a player who has been hidden since, and takes no other", async () => {
		for (const name of ["Skrytá", "Zmizelý"]) {
			const added = await apiRequest({
				path: "/api/players",
				method: "POST",
				cookie: admin.cookie,
				body: { name },
			})
			expect(added.status).toBe(201)
		}
		const { id, version } = await record({ ...DUEL, orange: ["Skrytá"] })
		await record({ ...DUEL, orange: ["Zmizelý"] })
		for (const player of ["Skrytá", "Zmizelý"]) {
			await callTool({ token, name: "delete_player", args: { player } })
		}

		const edited = await callTool<Match>({
			token,
			name: "edit_match",
			args: { matchId: id, version, orange: ["Skrytá"], scoreOrange: 4 },
		})
		expect(edited).toMatchObject({ scoreOrange: 4 })
		expect(namesOf(edited.orange)).toEqual(["Skrytá"])

		expect(
			await refusedTool({
				token,
				name: "edit_match",
				args: { matchId: id, version: edited.version, orange: ["Zmizelý"] },
			}),
		).toContain('No player called "Zmizelý"')
	})

	it("refuses an old version, no change, and somebody else's match", async () => {
		const { id, version } = await record(DUEL)
		const refusal = (args: Record<string, unknown>, as = token) =>
			refusedTool({
				token: as,
				name: "edit_match",
				args: { matchId: id, ...args },
			})

		expect(await refusal({ version })).toBe("Nothing to change.")
		expect(await refusal({ version, scoreOrange: 1 }, strangerToken)).toBe(
			"Only its players, whoever logged it or an admin can edit this match.",
		)
		await callTool({
			token,
			name: "edit_match",
			args: { matchId: id, version, scoreOrange: 1 },
		})
		expect(await refusal({ version, scoreOrange: 2 })).toMatch(
			/in the meantime/,
		)
	})
})

describe("swap_match_sides", () => {
	it("trades sides, scores and swaps", async () => {
		const { id, version } = await record({
			...DUEL,
			blue: ["Petr", "Adam"],
			orange: ["Eva"],
			roleSwaps: [{ side: "blue", scoreBlue: 3, scoreOrange: 2 }],
		})
		const swapped = await callTool<Match>({
			token,
			name: "swap_match_sides",
			args: { matchId: id, version },
		})

		expect(swapped).toMatchObject({
			scoreBlue: 7,
			scoreOrange: 10,
			roleSwaps: [{ side: "orange", scoreBlue: 2, scoreOrange: 3 }],
		})
		expect(namesOf(swapped.blue)).toEqual(["Eva"])
		expect(namesOf(swapped.orange)).toEqual(["Petr", "Adam"])
	})
})

describe("swap_match_sides on a match from before positions", () => {
	it("refuses rather than make positions up", async () => {
		const { id, version } = await record({
			...DUEL,
			blue: ["Petr", "Adam"],
			orange: ["Eva", "Jana Malá"],
		})
		await getDb(env)
			.update(matchPlayer)
			.set({ role: null })
			.where(eq(matchPlayer.matchId, id))

		expect(
			await refusedTool({
				token,
				name: "swap_match_sides",
				args: { matchId: id, version },
			}),
		).toContain("no positions recorded")
	})
})

describe("delete_match", () => {
	it("deletes and returns the change to undo", async () => {
		const { id } = await record(DUEL)
		const args = { matchId: id }

		expect(
			await refusedTool({ token: strangerToken, name: "delete_match", args }),
		).toMatch(/Only its players/)
		const { changeId } = await callTool<{ changeId: string }>({
			token,
			name: "delete_match",
			args,
		})
		expect(await refusedTool({ token, name: "get_match", args })).toBe(
			"This match doesn't exist.",
		)
		const undone = await apiRequest({
			path: `/api/history/${changeId}/undo`,
			method: "POST",
			cookie: member.cookie,
		})
		expect(undone.status).toBe(200)
		expect(await callTool({ token, name: "get_match", args })).toMatchObject({
			id,
		})
	})
})

describe("tournament matches", () => {
	it("are placed by their lineup, moved out and back in", async () => {
		const players = await callTool<{ id: string; name: string }[]>({
			token,
			name: "list_players",
		})
		const idOf = (name: string) =>
			players.find((player) => player.name === name)!.id
		const created = await apiRequest({
			path: "/api/tournaments",
			method: "POST",
			cookie: admin.cookie,
			body: {
				name: "Vánoce",
				format: "round_robin",
				mode: "1v1",
				entrants: ["Petr", "Jana Malá", "Eva"].map((name) => ({
					players: [idOf(name)],
				})),
			},
		})
		const { id: tournamentId } = await created.json<{ id: string }>()

		const match = await record({ ...DUEL, tournamentId })
		expect(match.tournamentId).toBe(tournamentId)
		// The pairing is played, so the same match no longer fits.
		expect(
			await refusedTool({
				token,
				name: "record_match",
				args: { ...DUEL, tournamentId },
			}),
		).toBe("These opponents have no match to play in this tournament.")

		const place = (version: number, to: string | null) =>
			callTool<Match>({
				token,
				name: "edit_match",
				args: { matchId: match.id, version, tournamentId: to },
			})
		expect((await place(1, null)).tournamentId).toBeNull()
		expect((await place(2, tournamentId)).tournamentId).toBe(tournamentId)

		const { matches } = await callTool<Page>({
			token,
			name: "list_matches",
			args: { inTournament: true },
		})
		expect(matches.map(({ id }) => id)).toEqual([match.id])
	})
})
