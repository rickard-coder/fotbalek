import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "./get-db"
import { player } from "./schema"

beforeAll(() => applyTestMigrations())

it("refuses a second visible player with the same name key", async () => {
	const db = getDb(env)
	await db.insert(player).values({ name: "Kuba", nameKey: "kuba" })

	await expect(
		db.insert(player).values({ name: "kuba", nameKey: "kuba" }),
	).rejects.toHaveProperty(
		"cause.message",
		expect.stringContaining("UNIQUE constraint failed: player.name_key"),
	)
})

it("lets a visible player share the name key of a hidden one", async () => {
	const db = getDb(env)
	await db
		.insert(player)
		.values({ name: "Pepa", nameKey: "pepa", hiddenAt: Date.now() })
	await db.insert(player).values({ name: "Pepa", nameKey: "pepa" })

	expect(await db.$count(player, eq(player.nameKey, "pepa"))).toBe(2)
})

it("lets a visible player share the name key of a deleted one", async () => {
	const db = getDb(env)
	await db
		.insert(player)
		.values({ name: "Tonda", nameKey: "tonda", deletedAt: Date.now() })
	await db.insert(player).values({ name: "Tonda", nameKey: "tonda" })

	expect(await db.$count(player, eq(player.nameKey, "tonda"))).toBe(2)
})
