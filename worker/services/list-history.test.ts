import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, user } from "../db/schema"
import { listHistory } from "./list-history"

const SAME_TIME = 5_000
const STORED = 60

const db = getDb(env)

beforeAll(async () => {
	await applyTestMigrations()
	await db
		.insert(user)
		.values({ id: "u1", name: "Adam", email: "u1@fotbalek.invalid" })
	for (let index = 0; index < STORED; index++) {
		await db.insert(change).values({
			id: `c${String(index).padStart(2, "0")}`,
			at: SAME_TIME,
			actorUserId: "u1",
			actorName: "Adam",
			entity: "account",
			entityId: "u1",
			action: "invite",
			summary: `Pozvánka ${index}`,
		})
	}
})

it("pages changes that share a time without skipping any", async () => {
	const first = await listHistory({ db, viewer: null })
	const last = first.at(-1)!
	const next = await listHistory({
		db,
		viewer: null,
		before: last.at,
		beforeId: last.id,
	})

	expect(first).toHaveLength(50)
	expect(next).toHaveLength(STORED - 50)
	expect(new Set([...first, ...next].map((item) => item.id)).size).toBe(STORED)
})
