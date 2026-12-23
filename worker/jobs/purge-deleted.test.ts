import { env } from "cloudflare:workers"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { agent, user, verification } from "../db/schema"
import { purgeDeleted } from "./purge-deleted"

const db = getDb(env)

beforeAll(() => applyTestMigrations())

it("deletes only the sign-in challenges that have expired", async () => {
	const now = Date.now()
	await db.insert(verification).values([
		{
			id: "expired",
			identifier: "challenge",
			value: "a",
			expiresAt: new Date(now - 1),
		},
		{
			id: "open",
			identifier: "challenge",
			value: "b",
			expiresAt: new Date(now + 60_000),
		},
	])

	await purgeDeleted({ db, now })

	const left = await db.select({ id: verification.id }).from(verification)
	expect(left).toEqual([{ id: "open" }])
})

it("deletes only the agents unused for too long", async () => {
	const now = Date.now()
	const common = { userId: "owner", clientId: "client", clientName: "Agent" }
	await db
		.insert(user)
		.values({ id: "owner", name: "Eva", email: "eva@fotbalek.invalid" })
	await db.insert(agent).values([
		{ ...common, id: "unused", expiresAt: now - 1 },
		{ ...common, id: "used", expiresAt: now + 60_000 },
	])

	await purgeDeleted({ db, now })

	expect(await db.select({ id: agent.id }).from(agent)).toEqual([
		{ id: "used" },
	])
})
