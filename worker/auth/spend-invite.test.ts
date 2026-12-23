import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, expect, it } from "vitest"
import { applyTestMigrations, signInAdmin } from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { invite } from "../db/schema"
import { spendInvite } from "./spend-invite"

const db = getDb(env)
let adminId: string

beforeAll(async () => {
	await applyTestMigrations()
	adminId = (await signInAdmin()).userId
})

const addInvite = async (id: string) => {
	await db.insert(invite).values({
		id,
		kind: "join",
		createdBy: adminId,
		expiresAt: Date.now() + 60_000,
	})
}

const usedAtOf = async (id: string) =>
	(await db.select().from(invite).where(eq(invite.id, id)).get())!.usedAt

it("marks the invite used once the write succeeds", async () => {
	await addInvite("spent")

	await spendInvite({ db, inviteId: "spent", write: async () => {} })

	expect(await usedAtOf("spent")).toBeTypeOf("number")
})

it("releases the invite when the write fails", async () => {
	await addInvite("released")
	const failure = new Error("write failed")

	await expect(
		spendInvite({
			db,
			inviteId: "released",
			write: () => Promise.reject(failure),
		}),
	).rejects.toBe(failure)
	expect(await usedAtOf("released")).toBeNull()
})

it("refuses an invite that is already used", async () => {
	await addInvite("twice")
	await spendInvite({ db, inviteId: "twice", write: async () => {} })

	await expect(
		spendInvite({ db, inviteId: "twice", write: async () => {} }),
	).rejects.toMatchObject({
		status: 410,
		message: "This invite has already been used.",
	})
})
