import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { passkey } from "../db/schema"

type AddPasskeyParams = { userId: string; id: string; createdAt: number }

let admin: Awaited<ReturnType<typeof signInAdmin>>
let member: Awaited<ReturnType<typeof signInMember>>

const db = getDb(env)

const addPasskey = ({ userId, id, createdAt }: AddPasskeyParams) =>
	db.insert(passkey).values({
		id,
		name: "Petr",
		publicKey: "secret-key",
		userId,
		credentialID: `credential-${id}`,
		counter: 0,
		deviceType: "multiDevice",
		backedUp: true,
		createdAt: new Date(createdAt),
	})

const isSignedIn = async (cookie: string) => {
	const response = await apiRequest({ path: "/api/me", cookie })
	const { user } = await response.json<{ user: unknown }>()
	return user !== null
}

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	await addPasskey({ userId: member.userId, id: "phone", createdAt: 1_000 })
	await addPasskey({ userId: member.userId, id: "laptop", createdAt: 2_000 })
	await addPasskey({ userId: admin.userId, id: "admins", createdAt: 3_000 })
})

describe("my passkeys", () => {
	it("are listed oldest first, without any key material", async () => {
		const response = await apiRequest({
			path: "/api/me/passkeys",
			cookie: member.cookie,
		})

		expect(await response.json()).toEqual([
			{ id: "phone", name: "Petr", createdAt: 1_000 },
			{ id: "laptop", name: "Petr", createdAt: 2_000 },
		])
	})

	it("can't be deleted by anyone else, the admin included", async () => {
		const response = await apiRequest({
			path: "/api/me/passkeys/phone",
			method: "DELETE",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(404)
		expect(await response.json()).toEqual({
			message: "This passkey doesn't exist.",
		})
		expect(await db.$count(passkey, eq(passkey.id, "phone"))).toBe(1)
	})

	it("are deleted one at a time", async () => {
		const response = await apiRequest({
			path: "/api/me/passkeys/phone",
			method: "DELETE",
			cookie: member.cookie,
		})

		expect(response.status).toBe(200)
		const left = await db.select({ id: passkey.id }).from(passkey)
		expect(left.map(({ id }) => id).toSorted()).toEqual(["admins", "laptop"])
	})
})

describe("without signing in", () => {
	it.each([
		["GET", "/api/me/passkeys"],
		["DELETE", "/api/me/passkeys/laptop"],
		["POST", "/api/me/sign-out-devices"],
	])("%s %s is refused", async (method, path) => {
		expect((await apiRequest({ path, method })).status).toBe(401)
	})
})

describe("signing out devices", () => {
	it("ends the user's own sessions only", async () => {
		const response = await apiRequest({
			path: "/api/me/sign-out-devices",
			method: "POST",
			cookie: member.cookie,
		})

		expect(await response.json()).toEqual({ signedOut: 1 })
		expect(await isSignedIn(member.cookie)).toBe(false)
		expect(await isSignedIn(admin.cookie)).toBe(true)
	})
})
