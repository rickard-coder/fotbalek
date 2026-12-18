import { env } from "cloudflare:workers"
import { type AnyColumn, and, eq, sql } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, match } from "../db/schema"
import {
	LIVE_ONLY,
	LOCK_MS,
	MATCH_LOCKED,
	MATCH_ONLY,
	PLAYER_ONLY,
	TOURNAMENT_ONLY,
} from "../domain/permissions"
import { LIVE_DRIVERS_ONLY } from "./live"

type Member = { cookie: string; userId: string; playerId: string }
type HistoryItem = { id: string; summary: string; canUndo: boolean }

const db = getDb(env)
let admin: { cookie: string; userId: string }
let eva: Member
let ivan: Member
const guests: Record<string, string> = {}

const call = (cookie: string, path: string, method = "GET", body?: unknown) =>
	apiRequest({ path, method, cookie, body })

const idOf = async (pending: Promise<Response>) => {
	const response = await pending
	if (!response.ok) throw new Error(await response.text())
	return (await response.json<{ id: string }>()).id
}

const record = (
	cookie: string,
	blue: string[],
	orange: string[],
	extra: Record<string, unknown> = {},
) =>
	idOf(
		call(cookie, "/api/matches", "POST", {
			mode: blue.length === 2 ? "2v2" : "1v1",
			blue,
			orange,
			scoreBlue: 10,
			scoreOrange: 4,
			...extra,
		}),
	)

const lastChangeOf = async (entityId: string) => {
	const rows = await db
		.select()
		.from(change)
		.where(eq(change.entityId, entityId))
		.orderBy(change.at)
	return rows.at(-1)!
}

// Lets time pass for one match: it was played and logged that much earlier.
const age = async (id: string, ms: number) => {
	const earlier = (snapshot: AnyColumn) =>
		sql`json_set(${snapshot}, '$.rows.match[0].playedAt', json_extract(${snapshot}, '$.rows.match[0].playedAt') - ${ms}, '$.rows.match[0].createdAt', json_extract(${snapshot}, '$.rows.match[0].createdAt') - ${ms})`
	await db.batch([
		db
			.update(match)
			.set({
				playedAt: sql`${match.playedAt} - ${ms}`,
				createdAt: sql`${match.createdAt} - ${ms}`,
			})
			.where(eq(match.id, id)),
		db
			.update(change)
			.set({ before: earlier(change.before), after: earlier(change.after) })
			.where(eq(change.entityId, id)),
	])
}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	eva = await signInMember({ adminCookie: admin.cookie, name: "Eva" })
	ivan = await signInMember({ adminCookie: admin.cookie, name: "Ivan" })
	for (const name of ["Host", "Druhý Host", "Třetí Host"]) {
		guests[name.split(" ")[0]!] = await idOf(
			call(admin.cookie, "/api/players", "POST", { name }),
		)
	}
})

describe("players", () => {
	it("refuses renaming someone else's player with an account", async () => {
		const response = await call(
			ivan.cookie,
			`/api/players/${eva.playerId}`,
			"PATCH",
			{ name: "Evička", version: 1 },
		)

		expect(response.status).toBe(403)
		expect(await response.json()).toEqual({ message: PLAYER_ONLY })
	})

	it("lets a member rename their own player and a guest, and the admin anyone", async () => {
		const own = await call(
			ivan.cookie,
			`/api/players/${ivan.playerId}`,
			"PATCH",
			{
				name: "Ivan Novák",
				version: 1,
			},
		)
		const guest = await call(
			ivan.cookie,
			`/api/players/${guests.Třetí}`,
			"PATCH",
			{ name: "Třetí Host Jr", version: 1 },
		)
		const byAdmin = await call(
			admin.cookie,
			`/api/players/${ivan.playerId}`,
			"PATCH",
			{ name: "Ivan", version: 2 },
		)

		expect([own.status, guest.status, byAdmin.status]).toEqual([200, 200, 200])
	})

	it("refuses deleting someone else's player with an account", async () => {
		const response = await call(
			ivan.cookie,
			`/api/players/${eva.playerId}`,
			"DELETE",
		)

		expect(response.status).toBe(403)
		expect(await response.json()).toEqual({ message: PLAYER_ONLY })
	})

	it("refuses merging a guest into someone else's player", async () => {
		const response = await call(
			ivan.cookie,
			`/api/players/${guests.Třetí}/merge`,
			"POST",
			{ intoId: eva.playerId },
		)

		expect(response.status).toBe(403)
		expect(await response.json()).toEqual({ message: PLAYER_ONLY })
	})
})

describe("matches", () => {
	it("lets only its players, its recorder and the admin edit a match", async () => {
		const id = await record(admin.cookie, [eva.playerId], [guests.Host!])

		const outsider = await call(ivan.cookie, `/api/matches/${id}`, "PATCH", {
			scoreOrange: 5,
			version: 1,
		})
		const player = await call(eva.cookie, `/api/matches/${id}`, "PATCH", {
			scoreOrange: 5,
			version: 1,
		})

		expect(outsider.status).toBe(403)
		expect(await outsider.json()).toEqual({ message: MATCH_ONLY })
		expect(player.status).toBe(200)
	})

	it("lets whoever recorded a match edit it without playing in it", async () => {
		const id = await record(ivan.cookie, [guests.Host!], [guests.Druhý!])

		const recorder = await call(ivan.cookie, `/api/matches/${id}`, "PATCH", {
			scoreOrange: 6,
			version: 1,
		})
		const outsider = await call(eva.cookie, `/api/matches/${id}`, "DELETE")

		expect(recorder.status).toBe(200)
		expect(outsider.status).toBe(403)
	})

	it("locks a match played and logged more than 7 days ago for everyone but the admin", async () => {
		const id = await record(admin.cookie, [eva.playerId], [guests.Host!])
		await age(id, LOCK_MS + 60_000)

		const player = await call(eva.cookie, `/api/matches/${id}`, "DELETE")
		const byAdmin = await call(admin.cookie, `/api/matches/${id}`, "PATCH", {
			scoreOrange: 3,
			version: 1,
		})

		expect(player.status).toBe(403)
		expect(await player.json()).toEqual({ message: MATCH_LOCKED })
		expect(byAdmin.status).toBe(200)
	})

	it("keeps a match dated back changeable for 7 days from when it was logged", async () => {
		const id = await record(ivan.cookie, [eva.playerId], [guests.Host!], {
			playedAt: Date.now() - LOCK_MS + 1000,
		})
		const recorded = await lastChangeOf(id)
		await age(id, 2000)

		const history = await (await call(eva.cookie, "/api/history")).json<
			HistoryItem[]
		>()
		const response = await call(eva.cookie, `/api/matches/${id}`, "DELETE")

		expect(history.find((item) => item.id === recorded.id)?.canUndo).toBe(true)
		expect(response.status).toBe(200)
	})

	it("lets a player of a match delete it", async () => {
		const id = await record(admin.cookie, [eva.playerId], [guests.Host!])

		const response = await call(eva.cookie, `/api/matches/${id}`, "DELETE")

		expect(response.status).toBe(200)
	})
})

describe("live matches", () => {
	it("lets only its players, its starter and the admin score or cancel", async () => {
		const id = await idOf(
			call(admin.cookie, "/api/live", "POST", {
				mode: "1v1",
				blue: [eva.playerId],
				orange: [guests.Host],
			}),
		)

		const outsiderGoal = await call(
			ivan.cookie,
			`/api/live/${id}/goal`,
			"POST",
			{ side: "blue" },
		)
		const playerGoal = await call(eva.cookie, `/api/live/${id}/goal`, "POST", {
			side: "blue",
		})
		const outsider = await call(ivan.cookie, `/api/live/${id}/cancel`, "POST")
		const player = await call(eva.cookie, `/api/live/${id}/cancel`, "POST")

		expect(outsiderGoal.status).toBe(403)
		expect(await outsiderGoal.json()).toEqual({ message: LIVE_DRIVERS_ONLY })
		expect(playerGoal.status).toBe(200)
		expect(outsider.status).toBe(403)
		expect(await outsider.json()).toEqual({ message: LIVE_ONLY })
		expect(player.status).toBe(200)
	})
})

describe("tournaments", () => {
	it("lets only the organizer and the admin change a tournament", async () => {
		const id = await idOf(
			call(eva.cookie, "/api/tournaments", "POST", {
				name: "Evin pohár",
				format: "round_robin",
				mode: "1v1",
				entrants: [{ players: [guests.Host] }, { players: [guests.Druhý] }],
			}),
		)

		const rename = await call(ivan.cookie, `/api/tournaments/${id}`, "PATCH", {
			name: "Ivanův pohár",
			version: 1,
		})
		const add = await call(
			ivan.cookie,
			`/api/tournaments/${id}/entrants`,
			"POST",
			{ players: [ivan.playerId] },
		)
		const remove = await call(ivan.cookie, `/api/tournaments/${id}`, "DELETE")
		const organizer = await call(
			eva.cookie,
			`/api/tournaments/${id}`,
			"PATCH",
			{ name: "Evin velký pohár", version: 1 },
		)
		const byAdmin = await call(
			admin.cookie,
			`/api/tournaments/${id}`,
			"PATCH",
			{ name: "Pohár", version: 2 },
		)

		expect([rename.status, add.status, remove.status]).toEqual([403, 403, 403])
		expect(await rename.json()).toEqual({ message: TOURNAMENT_ONLY })
		expect([organizer.status, byAdmin.status]).toEqual([200, 200])
	})
})

describe("history", () => {
	const historyAs = async (cookie: string) =>
		(await call(cookie, "/api/history")).json<HistoryItem[]>()

	it("offers and allows undo only to someone who could make the change", async () => {
		const id = await record(eva.cookie, [eva.playerId], [guests.Host!])
		const recorded = await lastChangeOf(id)

		const forIvan = await historyAs(ivan.cookie)
		const forEva = await historyAs(eva.cookie)
		const refused = await call(
			ivan.cookie,
			`/api/history/${recorded.id}/undo`,
			"POST",
		)
		const undone = await call(
			eva.cookie,
			`/api/history/${recorded.id}/undo`,
			"POST",
		)

		expect(forIvan.find((item) => item.id === recorded.id)?.canUndo).toBe(false)
		expect(forEva.find((item) => item.id === recorded.id)?.canUndo).toBe(true)
		expect(refused.status).toBe(403)
		expect(await refused.json()).toEqual({ message: MATCH_ONLY })
		expect(undone.status).toBe(200)
	})

	it("offers no undo without a sign-in", async () => {
		const items = await (await apiRequest({ path: "/api/history" })).json<
			HistoryItem[]
		>()

		expect(items.length).toBeGreaterThan(0)
		expect(items.every((item) => item.canUndo === false)).toBe(true)
	})

	it("refuses undoing a merge into someone else's player", async () => {
		const source = await idOf(
			call(admin.cookie, "/api/players", "POST", { name: "Dvojník" }),
		)
		await record(admin.cookie, [source], [guests.Host!])
		const merged = await call(
			admin.cookie,
			`/api/players/${source}/merge`,
			"POST",
			{ intoId: eva.playerId },
		)
		expect(merged.status).toBe(200)
		const [merge] = await db
			.select()
			.from(change)
			.where(and(eq(change.entityId, source), eq(change.action, "merge")))

		const refused = await call(
			ivan.cookie,
			`/api/history/${merge!.id}/undo`,
			"POST",
		)
		const byOwner = await call(
			eva.cookie,
			`/api/history/${merge!.id}/undo`,
			"POST",
		)

		expect(refused.status).toBe(403)
		expect(await refused.json()).toEqual({ message: PLAYER_ONLY })
		expect(byOwner.status).toBe(200)
	})
})
