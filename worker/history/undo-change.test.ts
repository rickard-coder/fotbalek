import { createScheduledController } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { and, desc, eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import {
	change,
	entrant,
	match,
	matchPlayer,
	player,
	tournament,
} from "../db/schema"
import worker from "../index"
import { purgeDeleted } from "../jobs/purge-deleted"

type HistoryItem = {
	id: string
	at: number
	actorName: string
	summary: string
	action: string
	undoable: boolean
}

const DAY_MS = 24 * 60 * 60 * 1000
const STALE = "Someone changed this in the meantime."

const db = getDb(env)
let admin: { cookie: string; userId: string }

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
})

const send = async (path: string, method: string, body?: unknown) => {
	const response = await apiRequest({
		path,
		method,
		cookie: admin.cookie,
		body,
	})
	if (!response.ok)
		throw new Error(`${response.status} ${await response.text()}`)
	return response.json<Record<string, string>>()
}

const createPlayer = async (name: string) =>
	(await send("/api/players", "POST", { name })).id!

const recordMatch = async (blue: string, orange: string, scoreOrange = 6) =>
	(
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [blue],
			orange: [orange],
			scoreBlue: 10,
			scoreOrange,
		})
	).id!

const editMatch = (id: string, scoreOrange: number, version: number) =>
	send(`/api/matches/${id}`, "PATCH", { scoreOrange, version })

const lastChangeOf = async (entityId: string) =>
	(await db
		.select()
		.from(change)
		.where(eq(change.entityId, entityId))
		.orderBy(desc(change.at))
		.limit(1)
		.get())!

const undo = (changeId: string, cookie = admin.cookie) =>
	apiRequest({
		path: `/api/history/${changeId}/undo`,
		method: "POST",
		cookie,
	})

const history = async (query = "") => {
	const response = await apiRequest({
		path: `/api/history${query}`,
		cookie: admin.cookie,
	})
	return response.json<HistoryItem[]>()
}

const historyItem = async (changeId: string) =>
	(await history()).find((item) => item.id === changeId)

const matchRow = (id: string) =>
	db.select().from(match).where(eq(match.id, id)).get()

const playerRow = (id: string) =>
	db.select().from(player).where(eq(player.id, id)).get()

describe("undo", () => {
	it("puts an edited score back and logs the reverse change", async () => {
		const tereza = await createPlayer("Tereza")
		const ondra = await createPlayer("Ondra")
		const id = await recordMatch(tereza, ondra)
		await editMatch(id, 7, 1)
		const edit = await lastChangeOf(id)

		const response = await undo(edit.id)

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			action: "undo",
			summary: "Undone: Edited match Tereza 10:7 Ondra (10:6 → 10:7)",
			actorName: "Admin",
		})
		expect(await matchRow(id)).toMatchObject({ scoreOrange: 6, version: 3 })
		expect(await lastChangeOf(id)).toMatchObject({
			action: "undo",
			summary: "Undone: Edited match Tereza 10:7 Ondra (10:6 → 10:7)",
			before: { version: 2, rows: { match: [{ scoreOrange: 7 }] } },
			after: { version: 3, rows: { match: [{ scoreOrange: 6 }] } },
		})
		expect(
			await db.select().from(change).where(eq(change.id, edit.id)).get(),
		).toMatchObject({
			revertedAt: expect.any(Number),
			revertedBy: admin.userId,
		})
	})

	it("undoes an edit logged before positions to no roles and no swaps", async () => {
		const blue = [await createPlayer("Obránce"), await createPlayer("Útočník")]
		const orange = [
			await createPlayer("Brankář"),
			await createPlayer("Střelec"),
		]
		const { id } = await send("/api/matches", "POST", {
			mode: "2v2",
			blue,
			orange,
			scoreBlue: 10,
			scoreOrange: 6,
			roleSwaps: [{ side: "blue", scoreBlue: 2, scoreOrange: 2 }],
		})
		await editMatch(id!, 7, 1)
		const edit = await lastChangeOf(id!)
		const before = edit.before as {
			rows: { match: Record<string, unknown>[]; matchPlayer: object[] }
		}
		const { roleSwaps: _, ...row } = before.rows.match[0]!
		await db
			.update(change)
			.set({
				before: {
					...before,
					rows: {
						...before.rows,
						match: [row],
						matchPlayer: before.rows.matchPlayer.map((seat) => {
							const { role: _, ...old } = seat as { role: unknown }
							return old
						}),
					},
				},
			})
			.where(eq(change.id, edit.id))

		const response = await undo(edit.id)

		expect(response.status).toBe(200)
		expect(await matchRow(id!)).toMatchObject({ scoreOrange: 6, roleSwaps: [] })
		expect(
			await db
				.select({ role: matchPlayer.role })
				.from(matchPlayer)
				.where(eq(matchPlayer.matchId, id!)),
		).toEqual([{ role: null }, { role: null }, { role: null }, { role: null }])
	})

	it("refuses once the same match was edited again", async () => {
		const filip = await createPlayer("Filip")
		const adam = await createPlayer("Adam")
		const id = await recordMatch(filip, adam)
		await editMatch(id, 7, 1)
		const first = await lastChangeOf(id)
		await editMatch(id, 8, 2)

		const response = await undo(first.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: STALE })
		expect(await matchRow(id)).toMatchObject({ scoreOrange: 8, version: 3 })
		expect(await historyItem(first.id)).toMatchObject({ undoable: false })
	})

	it("refuses a change that was already undone", async () => {
		const id = await recordMatch(
			await createPlayer("Jednou"),
			await createPlayer("Dvakrát"),
		)
		await editMatch(id, 7, 1)
		const edit = await lastChangeOf(id)
		await undo(edit.id)

		const response = await undo(edit.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: STALE })
		expect(await historyItem(edit.id)).toMatchObject({ undoable: false })
	})

	it("undoes an undo", async () => {
		const id = await recordMatch(
			await createPlayer("Tam"),
			await createPlayer("Zpátky"),
		)
		await editMatch(id, 7, 1)
		await undo((await lastChangeOf(id)).id)
		const reverse = await lastChangeOf(id)

		const response = await undo(reverse.id)

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({ scoreOrange: 7, version: 4 })
	})

	it("restores a deleted match", async () => {
		const id = await recordMatch(
			await createPlayer("Smazaná"),
			await createPlayer("Obnovená"),
		)
		const { changeId } = await send(`/api/matches/${id}`, "DELETE")

		const response = await undo(changeId!)

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			summary: "Restored match Smazaná 10:6 Obnovená",
		})
		expect(await matchRow(id)).toMatchObject({ deletedAt: null, version: 3 })
		expect(
			await db.select().from(matchPlayer).where(eq(matchPlayer.matchId, id)),
		).toHaveLength(2)
		expect((await apiRequest({ path: `/api/matches/${id}` })).status).toBe(200)
	})

	it("deletes a match whose recording is undone", async () => {
		const id = await recordMatch(
			await createPlayer("Omylem"),
			await createPlayer("Zapsaný"),
		)

		const response = await undo((await lastChangeOf(id)).id)

		expect(response.status).toBe(200)
		expect(await matchRow(id)).toMatchObject({
			deletedAt: expect.any(Number),
			version: 2,
		})
	})

	it("deletes a player whose creation is undone", async () => {
		const id = await createPlayer("Překlep")

		const response = await undo((await lastChangeOf(id)).id)

		expect(response.status).toBe(200)
		expect(await playerRow(id)).toMatchObject({
			deletedAt: expect.any(Number),
			version: 2,
		})
	})

	it("splits a merge: moves the rows back and unhides the source", async () => {
		const source = await createPlayer("Kubík")
		const target = await createPlayer("Jakub")
		const rival = await createPlayer("Soupeř")
		const first = await recordMatch(source, rival)
		const second = await recordMatch(rival, source)
		const { changeId } = await send(`/api/players/${source}/merge`, "POST", {
			intoId: target,
		})

		const response = await undo(changeId!)

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			action: "split",
			summary: "Undone: Merged player Kubík into Jakub",
		})
		const seats = await db
			.select({ matchId: matchPlayer.matchId })
			.from(matchPlayer)
			.where(eq(matchPlayer.playerId, source))
		expect(seats.map((seat) => seat.matchId).sort()).toEqual(
			[first, second].sort(),
		)
		expect(
			await db
				.select()
				.from(matchPlayer)
				.where(eq(matchPlayer.playerId, target)),
		).toEqual([])
		expect(await playerRow(source)).toMatchObject({
			hiddenAt: null,
			version: 3,
		})
	})

	it("moves tournament entries back on a split and forward again on its undo", async () => {
		const source = await createPlayer("Turnajník")
		const target = await createPlayer("Turnajová")
		const rival = await createPlayer("Protivník")
		const cup = (
			await send("/api/tournaments", "POST", {
				name: "Rozdělený pohár",
				format: "knockout",
				mode: "1v1",
				entrants: [{ players: [source] }, { players: [rival] }],
			})
		).id!
		await send("/api/matches", "POST", {
			mode: "1v1",
			blue: [source],
			orange: [rival],
			scoreBlue: 10,
			scoreOrange: 2,
			tournamentId: cup,
		})
		const { changeId } = await send(`/api/players/${source}/merge`, "POST", {
			intoId: target,
		})
		const entered = () =>
			db
				.select({ playerAId: entrant.playerAId })
				.from(entrant)
				.where(eq(entrant.tournamentId, cup))
				.orderBy(entrant.seed)
		const merged = await entered()

		const split = await undo(changeId!)
		const splitEntries = await entered()
		const remerged = await undo((await lastChangeOf(source)).id)

		expect(merged).toEqual([{ playerAId: target }, { playerAId: rival }])
		expect(split.status).toBe(200)
		expect(splitEntries).toEqual([{ playerAId: source }, { playerAId: rival }])
		expect(remerged.status).toBe(200)
		expect(await entered()).toEqual([
			{ playerAId: target },
			{ playerAId: rival },
		])
		expect(
			await db.select().from(tournament).where(eq(tournament.id, cup)).get(),
		).toMatchObject({ version: 4 })
	})

	it("refuses splitting the first of two chained merges until the second is split", async () => {
		const kuba = await createPlayer("Kubíček Řetěz")
		const jakub = await createPlayer("Jakub Řetěz")
		const novak = await createPlayer("Jakub Novák Řetěz")
		const played = await recordMatch(kuba, await createPlayer("Soupeř Řetěz"))
		const first = await send(`/api/players/${kuba}/merge`, "POST", {
			intoId: jakub,
		})
		const second = await send(`/api/players/${jakub}/merge`, "POST", {
			intoId: novak,
		})
		const seatOf = async () =>
			(await db
				.select({ playerId: matchPlayer.playerId })
				.from(matchPlayer)
				.where(
					and(eq(matchPlayer.matchId, played), eq(matchPlayer.side, "blue")),
				)
				.get())!.playerId

		const refused = await undo(first.changeId!)
		const refusedSeat = await seatOf()
		const secondSplit = await undo(second.changeId!)
		const firstSplit = await undo(first.changeId!)

		expect(refused.status).toBe(409)
		expect(await refused.json()).toEqual({ message: STALE })
		expect(refusedSeat).toBe(novak)
		expect(secondSplit.status).toBe(200)
		expect(firstSplit.status).toBe(200)
		expect(await seatOf()).toBe(kuba)
		expect(await playerRow(kuba)).toMatchObject({ hiddenAt: null })
	})

	it("merges again when a split is undone", async () => {
		const source = await createPlayer("Pepík")
		const target = await createPlayer("Josef")
		const played = await recordMatch(source, await createPlayer("Někdo"))
		const { changeId } = await send(`/api/players/${source}/merge`, "POST", {
			intoId: target,
		})
		await undo(changeId!)
		const split = await lastChangeOf(source)

		const response = await undo(split.id)

		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({ action: "merge" })
		expect(
			await db
				.select({ playerId: matchPlayer.playerId })
				.from(matchPlayer)
				.where(
					and(eq(matchPlayer.matchId, played), eq(matchPlayer.side, "blue")),
				)
				.get(),
		).toEqual({ playerId: target })
		expect(await playerRow(source)).toMatchObject({
			hiddenAt: expect.any(Number),
			version: 4,
		})
	})

	it("refuses to undo a match edit once a merge moved its players", async () => {
		const source = await createPlayer("Sloučený")
		const target = await createPlayer("Hlavní")
		const id = await recordMatch(source, await createPlayer("Třetí"))
		await editMatch(id, 7, 1)
		const edit = await lastChangeOf(id)
		await send(`/api/players/${source}/merge`, "POST", { intoId: target })

		const response = await undo(edit.id)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({ message: STALE })
		expect(await matchRow(id)).toMatchObject({ version: 3 })
		expect(
			await db
				.select({ playerId: matchPlayer.playerId })
				.from(matchPlayer)
				.where(and(eq(matchPlayer.matchId, id), eq(matchPlayer.side, "blue")))
				.get(),
		).toEqual({ playerId: target })
	})

	it("refuses to restore a match whose player was deleted since", async () => {
		const leaving = await createPlayer("Odcházející")
		const id = await recordMatch(leaving, await createPlayer("Zbývající"))
		const { changeId } = await send(`/api/matches/${id}`, "DELETE")
		await send(`/api/players/${leaving}`, "DELETE")

		const response = await undo(changeId!)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "A player from this match has been deleted.",
		})
		expect(await matchRow(id)).toMatchObject({
			deletedAt: expect.any(Number),
		})
	})

	it("refuses to bring back a player whose name was taken since", async () => {
		const first = await createPlayer("Dvojník")
		const { changeId } = await send(`/api/players/${first}`, "DELETE")
		await createPlayer("dvojník")

		const response = await undo(changeId!)

		expect(response.status).toBe(409)
		expect(await response.json()).toEqual({
			message: "The name Dvojník is taken.",
		})
		expect(await playerRow(first)).toMatchObject({
			deletedAt: expect.any(Number),
		})
	})

	it("refuses an account change", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Nováček",
		})
		const joined = await lastChangeOf(member.userId)

		const response = await undo(joined.id)

		expect(response.status).toBe(400)
		expect(await response.json()).toEqual({
			message: "This change can't be undone.",
		})
		expect(await historyItem(joined.id)).toMatchObject({ undoable: false })
	})

	it("needs a signed-in user", async () => {
		const id = await createPlayer("Nepřihlášený")

		const response = await undo((await lastChangeOf(id)).id, "")

		expect(response.status).toBe(401)
	})

	it("answers 404 for an unknown change", async () => {
		const response = await undo("missing")

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This change doesn't exist.",
		})
	})
})

describe("history", () => {
	it("lists changes newest first and pages by time", async () => {
		const id = await createPlayer("Historik")
		await send(`/api/players/${id}`, "PATCH", { name: "Kronikář", version: 1 })

		const page = await history()
		const [newest] = page
		const older = await history(`?before=${newest!.at}`)

		expect(page.length).toBeLessThanOrEqual(50)
		const times = page.map((item) => item.at)
		expect(times).toEqual(times.toSorted((a, b) => b - a))
		expect(
			page.find(
				(item) => item.summary === "Renamed player Historik to Kronikář",
			),
		).toMatchObject({ action: "update", actorName: "Admin", undoable: true })
		expect(older.length).toBeGreaterThan(0)
		expect(older.every((item) => item.at < newest!.at)).toBe(true)
	})
})

describe("purgeDeleted", () => {
	it("removes a match 30 days after its delete, and then it cannot come back", async () => {
		const id = await recordMatch(
			await createPlayer("Zapomenutý"),
			await createPlayer("Navždy"),
		)
		const { changeId } = await send(`/api/matches/${id}`, "DELETE")
		const { deletedAt } = (await matchRow(id))!

		const early = await purgeDeleted({ db, now: deletedAt! + 29 * DAY_MS })
		const kept = await matchRow(id)
		const purged = await purgeDeleted({ db, now: deletedAt! + 31 * DAY_MS })

		expect(early).toBe(0)
		expect(kept).toBeDefined()
		expect(purged).toBeGreaterThanOrEqual(1)
		expect(await matchRow(id)).toBeUndefined()
		expect(
			await db.select().from(matchPlayer).where(eq(matchPlayer.matchId, id)),
		).toEqual([])
		expect(await historyItem(changeId!)).toMatchObject({ undoable: false })
		const response = await undo(changeId!)
		expect(response.status).toBe(410)
		expect(await response.json()).toEqual({
			message: "This can't be restored anymore.",
		})
	})

	it("removes a deleted player but keeps one still named in a match", async () => {
		const gone = await createPlayer("Odešel")
		const kept = await createPlayer("Zůstal")
		const rival = await createPlayer("Svědek")
		const played = await recordMatch(kept, rival)
		await send(`/api/matches/${played}`, "DELETE")
		await send(`/api/players/${gone}`, "DELETE")
		await send(`/api/players/${kept}`, "DELETE")
		const hidden = await createPlayer("Skrytý")
		await recordMatch(hidden, rival)
		await send(`/api/players/${hidden}`, "DELETE")
		const { deletedAt } = (await playerRow(kept))!
		await db.update(match).set({ deletedAt: null }).where(eq(match.id, played))

		await purgeDeleted({ db, now: deletedAt! + 31 * DAY_MS })

		expect(await playerRow(gone)).toBeUndefined()
		expect(await playerRow(kept)).toBeDefined()
		expect(await playerRow(hidden)).toMatchObject({
			hiddenAt: expect.any(Number),
		})
	})

	it("keeps a purged tournament's matches, out of the tournament, with the leaderboard unchanged", async () => {
		const first = await createPlayer("Pohárový")
		const second = await createPlayer("Soupeřící")
		const cup = (
			await send("/api/tournaments", "POST", {
				name: "Zapomenutý pohár",
				format: "round_robin",
				mode: "1v1",
				entrants: [{ players: [first] }, { players: [second] }],
			})
		).id!
		const played = (
			await send("/api/matches", "POST", {
				mode: "1v1",
				blue: [first],
				orange: [second],
				scoreBlue: 10,
				scoreOrange: 3,
				tournamentId: cup,
			})
		).id!
		await send(`/api/tournaments/${cup}`, "DELETE")
		const leaderboard = () =>
			apiRequest({ path: "/api/leaderboard?mode=1v1" }).then((response) =>
				response.json(),
			)
		const ranked = await leaderboard()
		const { deletedAt } = (await db
			.select()
			.from(tournament)
			.where(eq(tournament.id, cup))
			.get())!

		await purgeDeleted({ db, now: deletedAt! + 31 * DAY_MS })

		expect(
			await db.select().from(tournament).where(eq(tournament.id, cup)).get(),
		).toBeUndefined()
		expect(await matchRow(played)).toMatchObject({
			status: "finished",
			deletedAt: null,
			tournamentId: null,
			stage: null,
			blueEntrantId: null,
			orangeEntrantId: null,
		})
		expect(
			await db
				.select()
				.from(matchPlayer)
				.where(eq(matchPlayer.matchId, played)),
		).toHaveLength(2)
		expect(await leaderboard()).toEqual(ranked)
	})

	it("splits an old merge even after one of its moved matches was purged", async () => {
		const source = await createPlayer("Sloučený Dávno")
		const target = await createPlayer("Hlavní Dávno")
		const rival = await createPlayer("Soupeř Dávno")
		const kept = await recordMatch(source, rival)
		const gone = await recordMatch(rival, source)
		const { changeId } = await send(`/api/players/${source}/merge`, "POST", {
			intoId: target,
		})
		await send(`/api/matches/${gone}`, "DELETE")
		const { deletedAt } = (await matchRow(gone))!
		await purgeDeleted({ db, now: deletedAt! + 31 * DAY_MS })

		const response = await undo(changeId!)

		expect(response.status).toBe(200)
		expect(await matchRow(gone)).toBeUndefined()
		expect(
			await db
				.select({ playerId: matchPlayer.playerId })
				.from(matchPlayer)
				.where(and(eq(matchPlayer.matchId, kept), eq(matchPlayer.side, "blue")))
				.get(),
		).toEqual({ playerId: source })
	})

	it("runs from the daily cron", async () => {
		const id = await createPlayer("Cron")
		await send(`/api/players/${id}`, "DELETE")
		const { deletedAt } = (await playerRow(id))!

		await worker.scheduled(
			createScheduledController({
				cron: "0 3 * * *",
				scheduledTime: deletedAt! + 31 * DAY_MS,
			}),
			env,
		)

		expect(await playerRow(id)).toBeUndefined()
	})
})
