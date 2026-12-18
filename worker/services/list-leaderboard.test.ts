import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { recordingDb } from "../__support__/recording-db"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, match, matchPlayer, player, user } from "../db/schema"
import { listLeaderboard } from "./list-leaderboard"

const STORED = 30
const CACHED_READ_BUDGET = 3

const db = getDb(env)

const insertFinished = async (id: string) => {
	await db.insert(match).values({
		id,
		mode: "1v1",
		status: "finished",
		scoreBlue: 10,
		scoreOrange: 4,
		playedAt: 1_000,
		createdBy: "u1",
		updatedAt: 1,
	})
	await db.insert(matchPlayer).values([
		{ matchId: id, side: "blue", position: 0, playerId: "p1" },
		{ matchId: id, side: "orange", position: 0, playerId: "p2" },
	])
}

const logChange = (entityId: string) =>
	db.insert(change).values({
		actorUserId: "u1",
		actorName: "Adam",
		entity: "match",
		entityId,
		action: "create",
		summary: "Zapsán zápas",
	})

beforeAll(async () => {
	await applyTestMigrations()
	await db.insert(player).values([
		{ id: "p1", name: "Adam", nameKey: "adam" },
		{ id: "p2", name: "Bára", nameKey: "bara" },
	])
	await db
		.insert(user)
		.values({ id: "u1", name: "Adam", email: "u1@fotbalek.invalid" })
	for (let index = 0; index < STORED; index++) {
		await insertFinished(`m${index}`)
	}
	await logChange("m0")
})

it("reuses the ranking until a change is logged", async () => {
	const first = await listLeaderboard({ db, mode: "1v1" })
	const cached = recordingDb()

	const again = await listLeaderboard({ db: cached.db, mode: "1v1" })
	const cachedReads = await cached.rowsRead()
	await insertFinished("late")
	await logChange("late")
	const fresh = recordingDb()
	const updated = await listLeaderboard({ db: fresh.db, mode: "1v1" })

	expect(again).toEqual(first)
	expect(cachedReads).toBeLessThanOrEqual(CACHED_READ_BUDGET)
	expect(await fresh.rowsRead()).toBeGreaterThan(STORED)
	expect(updated.matchCount).toBe(STORED + 1)
	expect(updated.rows[0]).toMatchObject({ playerId: "p1", played: STORED + 1 })
})
