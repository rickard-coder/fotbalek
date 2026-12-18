import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { recordingDb } from "../__support__/recording-db"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { match, matchPlayer, matchSegment, player, user } from "../db/schema"
import { getLiveMatch, listLiveMatches } from "./list-live-matches"

const FINISHED = 60
const POLL_BUDGET = 30

const db = getDb(env)

type InsertMatchParams = { id: string; status: "live" | "finished" }

const insertMatch = ({ id, status }: InsertMatchParams) =>
	db.batch([
		db.insert(match).values({
			id,
			mode: "1v1",
			status,
			scoreBlue: status === "finished" ? 10 : 3,
			scoreOrange: 4,
			playedAt: 1,
			createdBy: "u1",
			updatedAt: 1,
		}),
		db.insert(matchPlayer).values([
			{ matchId: id, side: "blue", position: 0, playerId: "p1" },
			{ matchId: id, side: "orange", position: 0, playerId: "p2" },
		]),
		db.insert(matchSegment).values({
			matchId: id,
			startedAt: 0,
			endedAt: status === "finished" ? 1 : null,
		}),
	])

beforeAll(async () => {
	await applyTestMigrations()
	await db.insert(player).values([
		{ id: "p1", name: "Adam", nameKey: "adam" },
		{ id: "p2", name: "Bára", nameKey: "bara" },
	])
	await db.insert(user).values({
		id: "u1",
		name: "Adam",
		email: "u1@fotbalek.invalid",
	})
	for (let index = 0; index < FINISHED; index++) {
		await insertMatch({ id: `done-${index}`, status: "finished" })
	}
	await insertMatch({ id: "now", status: "live" })
})

it("reads only the unfinished matches, however many are finished", async () => {
	const recording = recordingDb()

	const live = await listLiveMatches({ db: recording.db, viewerId: null })

	expect(live.running).toMatchObject({
		id: "now",
		blue: [{ id: "p1", name: "Adam" }],
		orange: [{ id: "p2", name: "Bára" }],
	})
	expect(await recording.rowsRead()).toBeLessThanOrEqual(POLL_BUDGET)
})

it("reads one live match without touching the finished ones", async () => {
	const recording = recordingDb()

	const live = await getLiveMatch({
		db: recording.db,
		id: "now",
		viewerId: null,
	})

	expect(live.id).toBe("now")
	expect(await recording.rowsRead()).toBeLessThanOrEqual(POLL_BUDGET)
})
