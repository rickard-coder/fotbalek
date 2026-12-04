import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, player, user } from "../db/schema"
import { changeInsert, recordChange } from "./record-change"

const db = getDb(env)
const actor = { id: "user-1", name: "Kuba" }

beforeAll(async () => {
	await applyTestMigrations()
	await db
		.insert(player)
		.values({ id: "player-1", name: "Kuba", nameKey: "kuba" })
	await db.insert(user).values({
		id: actor.id,
		name: "Kuba",
		email: "user-1@fotbalek.invalid",
		playerId: "player-1",
	})
})

it("returns the change it wrote", async () => {
	const row = await recordChange({
		db,
		actor,
		entity: "player",
		entityId: "player-1",
		action: "update",
		summary: "Kuba přejmenován na Kuba",
		before: { name: "kuba" },
		after: { name: "Kuba" },
	})

	expect(row).toMatchObject({
		actorUserId: "user-1",
		actorName: "Kuba",
		entity: "player",
		entityId: "player-1",
		before: { name: "kuba" },
		after: { name: "Kuba" },
		revertedAt: null,
	})
	expect(
		await db.select().from(change).where(eq(change.id, row.id)).get(),
	).toEqual(row)
})

it("writes nothing when a statement batched with it fails", async () => {
	const before = await db.$count(change)

	await expect(
		db.batch([
			changeInsert({
				db,
				actor,
				entity: "player",
				entityId: "player-2",
				action: "create",
				summary: "Přidán hráč kuba",
				before: null,
				after: null,
			}),
			db.insert(player).values({ name: "kuba", nameKey: "kuba" }),
		]),
	).rejects.toThrow()
	expect(await db.$count(change)).toBe(before)
})
