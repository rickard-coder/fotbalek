import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations, redeem } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { player, user } from "../db/schema"

const db = getDb(env)

beforeAll(() => applyTestMigrations())

it("makes only one of two simultaneous setup redeems the admin", async () => {
	const responses = await Promise.all([
		redeem({ token: env.SETUP_TOKEN, newPlayerName: "Jana" }),
		redeem({ token: env.SETUP_TOKEN, newPlayerName: "Petr" }),
	])

	expect(responses.map((r) => r.status).toSorted()).toEqual([200, 409])
	const lost = responses.find((r) => r.status === 409)!
	expect(await lost.json()).toMatchObject({
		message: "Fotbálek already has an admin.",
	})
	expect(await db.$count(user, eq(user.role, "admin"))).toBe(1)
	expect(await db.$count(player)).toBe(1)
})

it("refuses a second admin row outright", async () => {
	await db
		.insert(player)
		.values({ id: "second", name: "Druhý", nameKey: "druhý" })

	await expect(
		db.insert(user).values({
			id: "second",
			name: "Druhý",
			email: "second@fotbalek.invalid",
			playerId: "second",
			role: "admin",
		}),
	).rejects.toHaveProperty(
		"cause.message",
		expect.stringContaining("UNIQUE constraint failed: user.role"),
	)
})
