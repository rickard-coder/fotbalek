import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	redeem,
	sessionCookieOf,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, user } from "../db/schema"

const db = getDb(env)

beforeAll(() => applyTestMigrations())

it("offers the setup invite while nobody has an account", async () => {
	const response = await apiRequest({ path: `/api/invites/${env.SETUP_TOKEN}` })

	expect(response.status).toBe(200)
	expect(await response.json()).toEqual({ kind: "setup", players: [] })
})

it("refuses a token that only starts like the setup token", async () => {
	const response = await redeem({
		token: env.SETUP_TOKEN.slice(0, -1),
		newPlayerName: "Jana",
	})

	expect(response.status).toBe(404)
})

it("makes the first account the admin and signs it in", async () => {
	const response = await redeem({
		token: env.SETUP_TOKEN,
		newPlayerName: " Jana ",
	})
	expect(response.status).toBe(200)
	const { user: redeemed } = await response.json<{
		user: { id: string; playerId: string }
	}>()

	const me = await apiRequest({
		path: "/api/me",
		cookie: sessionCookieOf(response),
	})
	expect(await me.json()).toEqual({
		user: {
			id: redeemed.id,
			name: "Jana",
			playerId: redeemed.playerId,
			role: "admin",
		},
	})
	expect(
		await db.select().from(change).where(eq(change.entityId, redeemed.id)),
	).toEqual([
		expect.objectContaining({
			entity: "account",
			action: "setup",
			summary: "Nový správce: Jana",
			actorUserId: redeemed.id,
			actorName: "Jana",
			before: null,
			after: null,
		}),
	])
})

it("refuses the setup token once there is an admin", async () => {
	const response = await redeem({
		token: env.SETUP_TOKEN,
		newPlayerName: "Druhý",
	})
	const preview = await apiRequest({ path: `/api/invites/${env.SETUP_TOKEN}` })

	expect(response.status).toBe(409)
	expect(await response.json()).toMatchObject({
		message: "Fotbálek už má správce.",
	})
	expect(preview.status).toBe(409)
	expect(await db.$count(user)).toBe(1)
})
