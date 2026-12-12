import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import {
	change,
	match,
	matchPlayer,
	matchSegment,
	player,
	user,
} from "../db/schema"
import { changeInsert } from "./record-change"
import { refuseConflict } from "./refuse-conflict"
import { restoreSnapshot, snapshotOf } from "./snapshots"

const db = getDb(env)
const actor = { id: "user-1", name: "Tereza" }

beforeAll(async () => {
	await applyTestMigrations()
	await db.insert(player).values([
		{ id: "tereza", name: "Tereza", nameKey: "tereza" },
		{ id: "ondra", name: "Ondra", nameKey: "ondra" },
		{ id: "filip", name: "Filip", nameKey: "filip" },
	])
	await db.insert(user).values({
		id: actor.id,
		name: "Tereza",
		email: "user-1@fotbalek.invalid",
		playerId: "tereza",
	})
	await db.insert(match).values({
		id: "match-1",
		mode: "1v1",
		status: "finished",
		scoreBlue: 10,
		scoreOrange: 6,
		playedAt: 1_000,
		durationMs: 60_000,
		createdBy: actor.id,
		updatedAt: 1_000,
	})
	await db.insert(matchPlayer).values([
		{ matchId: "match-1", side: "orange", position: 0, playerId: "ondra" },
		{ matchId: "match-1", side: "blue", position: 0, playerId: "tereza" },
	])
	await db.insert(matchSegment).values({
		id: "segment-1",
		matchId: "match-1",
		startedAt: 0,
		endedAt: 60_000,
	})
})

describe("snapshotOf", () => {
	it("holds a match row with its players and segments", async () => {
		const snapshot = await snapshotOf({ db, entity: "match", id: "match-1" })

		expect(snapshot).toMatchObject({
			entity: "match",
			version: 1,
			rows: {
				match: [{ id: "match-1", scoreBlue: 10, scoreOrange: 6 }],
				matchPlayer: [
					{ side: "blue", position: 0, playerId: "tereza" },
					{ side: "orange", position: 0, playerId: "ondra" },
				],
				matchSegment: [{ id: "segment-1", endedAt: 60_000 }],
			},
		})
		expect(snapshot!.rows.match[0]).not.toHaveProperty("version")
	})

	it("holds a player row", async () => {
		expect(
			await snapshotOf({ db, entity: "player", id: "filip" }),
		).toMatchObject({
			entity: "player",
			version: 1,
			rows: { player: [{ id: "filip", name: "Filip" }] },
		})
	})

	it("is undefined for a row that does not exist", async () => {
		expect(
			await snapshotOf({ db, entity: "match", id: "missing" }),
		).toBeUndefined()
	})
})

describe("restoreSnapshot", () => {
	it("writes the snapshot's rows and version", async () => {
		const before = (await snapshotOf({ db, entity: "match", id: "match-1" }))!
		const [row] = before.rows.match
		const edited = {
			...before,
			version: 2,
			rows: {
				match: [{ ...row, scoreOrange: 9 }] as typeof before.rows.match,
				matchPlayer: before.rows.matchPlayer.map((seat) =>
					seat.side === "orange" ? { ...seat, playerId: "filip" } : seat,
				),
				matchSegment: [],
			},
		}

		await db.batch([
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: "match-1",
				action: "update",
				summary: "Upraven zápas",
				before,
				after: edited,
			}),
			...restoreSnapshot({ db, snapshot: edited, from: 1 }),
		])

		expect(await snapshotOf({ db, entity: "match", id: "match-1" })).toEqual(
			edited,
		)
	})

	it("restores a snapshot from before positions with no roles and no swaps", async () => {
		await db.insert(match).values({
			id: "match-2",
			mode: "2v1",
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 3,
			roleSwaps: [{ side: "blue", scoreBlue: 4, scoreOrange: 1 }],
			playedAt: 2_000,
			createdBy: actor.id,
			updatedAt: 2_000,
		})
		await db.insert(matchPlayer).values([
			{
				matchId: "match-2",
				side: "blue",
				position: 0,
				playerId: "tereza",
				role: "defense",
			},
			{
				matchId: "match-2",
				side: "blue",
				position: 1,
				playerId: "filip",
				role: "attack",
			},
			{ matchId: "match-2", side: "orange", position: 0, playerId: "ondra" },
		])
		const current = (await snapshotOf({ db, entity: "match", id: "match-2" }))!
		const { roleSwaps: _, ...row } = current.rows.match[0]
		const old = {
			...current,
			version: 2,
			rows: {
				...current.rows,
				match: [row],
				matchPlayer: current.rows.matchPlayer.map(
					({ role: _, ...seat }) => seat,
				),
			},
		} as unknown as typeof current

		const [first, ...rest] = restoreSnapshot({ db, snapshot: old, from: 1 })
		await db.batch([first, ...rest])

		const restored = await snapshotOf({ db, entity: "match", id: "match-2" })
		expect(restored).toMatchObject({
			version: 2,
			rows: {
				match: [{ roleSwaps: [] }],
				matchPlayer: [
					{ playerId: "tereza", role: null },
					{ playerId: "filip", role: null },
					{ playerId: "ondra", role: null },
				],
			},
		})
	})

	it("rolls back the whole batch when the version moved on", async () => {
		const current = (await snapshotOf({ db, entity: "player", id: "ondra" }))!
		const renamed = {
			...current,
			version: 2,
			rows: {
				player: [
					{ ...current.rows.player[0], name: "Ondřej", nameKey: "ondřej" },
				] as typeof current.rows.player,
			},
		}
		const changesBefore = await db.$count(change)

		const failure = await db
			.batch([
				changeInsert({
					db,
					actor,
					entity: "player",
					entityId: "ondra",
					action: "update",
					summary: "Ondra přejmenován na Ondřej",
					before: current,
					after: renamed,
				}),
				...restoreSnapshot({ db, snapshot: renamed, from: 7 }),
			])
			.catch((error: unknown) => refuseConflict({ error }))

		expect(failure).toMatchObject({
			status: 409,
			message: "Tuhle věc mezitím někdo znovu změnil.",
		})
		expect(await db.$count(change)).toBe(changesBefore)
		expect(
			await db.select().from(player).where(eq(player.id, "ondra")).get(),
		).toMatchObject({ name: "Ondra", version: 1 })
	})
})
