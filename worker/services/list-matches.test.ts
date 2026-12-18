import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { recordingDb } from "../__support__/recording-db"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { match, user } from "../db/schema"
import { loadRanking } from "./list-leaderboard"
import { listMatches } from "./list-matches"

const STORED = 300
const PAGE_BUDGET = 150

const db = getDb(env)

beforeAll(async () => {
	await applyTestMigrations()
	await db
		.insert(user)
		.values({ id: "u1", name: "Adam", email: "u1@fotbalek.invalid" })
	const rows = Array.from({ length: STORED }, (_, index) => ({
		id: `m${String(index).padStart(3, "0")}`,
		mode: "1v1" as const,
		status: "finished" as const,
		scoreBlue: 10,
		scoreOrange: 4,
		playedAt: 1_000 + index,
		createdBy: "u1",
		updatedAt: 1,
	}))
	for (const row of rows) {
		await db.insert(match).values(row)
	}
})

it("reads one page of matches, not every finished match", async () => {
	// Each match's ELO change comes from the ranking every read model shares,
	// which reads all matches once per change to the data, not per page.
	await loadRanking({ db })
	const recording = recordingDb()

	const page = await listMatches({ db: recording.db, viewerId: null })

	expect(page).toHaveLength(50)
	expect(page[0]!.id).toBe("m299")
	expect(await recording.rowsRead()).toBeLessThanOrEqual(PAGE_BUDGET)
})

it("lists matches logged with the same time newest entered first, and pages through them", async () => {
	const tied = ["t-a", "t-c", "t-b"]
	for (const [index, id] of tied.entries()) {
		await db.insert(match).values({
			id,
			mode: "1v1",
			status: "finished",
			scoreBlue: 10,
			scoreOrange: 4,
			playedAt: 9_000,
			createdBy: "u1",
			createdAt: 50 + index,
			updatedAt: 1,
		})
	}

	const page = await listMatches({ db, viewerId: null })
	const [newest] = page
	const rest = await listMatches({
		db,
		viewerId: null,
		before: newest!.playedAt,
		beforeCreatedAt: newest!.createdAt,
		beforeId: newest!.id,
	})

	expect(page.slice(0, 3).map(({ id }) => id)).toEqual(["t-b", "t-c", "t-a"])
	expect(rest.slice(0, 3).map(({ id }) => id)).toEqual(["t-c", "t-a", "m299"])
})
