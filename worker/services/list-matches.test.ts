import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { recordingDb } from "../__support__/recording-db"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { match, user } from "../db/schema"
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
	for (let start = 0; start < rows.length; start += 50) {
		await db.batch(
			rows
				.slice(start, start + 50)
				.map((row) => db.insert(match).values(row)) as [
				ReturnType<typeof db.insert>,
			],
		)
	}
})

it("reads one page of matches, not every finished match", async () => {
	const recording = recordingDb()

	const page = await listMatches({ db: recording.db })

	expect(page).toHaveLength(50)
	expect(page[0]!.id).toBe("m299")
	expect(await recording.rowsRead()).toBeLessThanOrEqual(PAGE_BUDGET)
})
