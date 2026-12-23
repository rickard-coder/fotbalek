import { env } from "cloudflare:workers"
import { and, eq, sql } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	inviteTokenOf,
	redeem,
	sessionCookieOf,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { change, invite, passkey, player, session, user } from "../db/schema"
import { hashInviteToken } from "./invite-token"

const DAY_MS = 24 * 60 * 60 * 1000

const db = getDb(env)
let admin: { cookie: string; userId: string }

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
})

const createJoinInvite = async (cookie: string) => {
	const response = await apiRequest({
		path: "/api/invites",
		method: "POST",
		cookie,
	})
	const { url } = await response.json<{ url: string }>()
	return inviteTokenOf(url)
}

const createRecoveryInvite = async (userId: string) => {
	const response = await apiRequest({
		path: `/api/admin/users/${userId}/recovery-invite`,
		method: "POST",
		cookie: admin.cookie,
	})
	const { url } = await response.json<{ url: string }>()
	return inviteTokenOf(url)
}

const previewOf = (token: string) =>
	apiRequest({ path: "/api/invites/preview", method: "POST", body: { token } })

const removeAccess = (userId: string) =>
	apiRequest({
		path: `/api/admin/users/${userId}/remove-access`,
		method: "POST",
		cookie: admin.cookie,
	})

const meOf = async (cookie: string) => {
	const response = await apiRequest({ path: "/api/me", cookie })
	return response.json<{ user: { id: string; playerId: string } | null }>()
}

const accountChanges = (userId: string) =>
	db
		.select()
		.from(change)
		.where(and(eq(change.entity, "account"), eq(change.entityId, userId)))
		.orderBy(change.at)

const addGuest = async (name: string) => {
	const [guest] = await db
		.insert(player)
		.values({ name, nameKey: name.toLowerCase() })
		.returning()
	return guest!
}

describe("join invite", () => {
	it("logs who created it", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Zvoucí",
		})

		await apiRequest({
			path: "/api/invites",
			method: "POST",
			cookie: member.cookie,
		})

		expect(await accountChanges(member.userId)).toContainEqual(
			expect.objectContaining({
				action: "invite",
				summary: "Invite created: Zvoucí",
				actorUserId: member.userId,
			}),
		)
	})

	it("needs a signed-in user to create one", async () => {
		const response = await apiRequest({ path: "/api/invites", method: "POST" })

		expect(response.status).toBe(401)
		expect(await response.json()).toEqual({
			message: "Sign in to do this.",
		})
	})

	it("stores only the token's hash and expires in 7 days", async () => {
		const response = await apiRequest({
			path: "/api/invites",
			method: "POST",
			cookie: admin.cookie,
		})
		const { url, id } = await response.json<{ url: string; id: string }>()
		const token = inviteTokenOf(url)

		expect(response.status).toBe(201)
		expect(id).toBe(await hashInviteToken(token))
		expect(url).toBe(`${env.APP_URL}/pozvanka/${token}`)
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
		const stored = await db.select({ id: invite.id }).from(invite)
		expect(stored.map((row) => row.id)).not.toContain(token)
		const hashed = await db
			.select()
			.from(invite)
			.where(eq(invite.id, await hashInviteToken(token)))
			.get()
		expect(hashed).toMatchObject({
			kind: "join",
			createdBy: admin.userId,
			usedAt: null,
		})
		expect(hashed!.expiresAt - hashed!.createdAt).toBe(7 * DAY_MS)
	})

	it("is redeemable once and logs the new account", async () => {
		const token = await createJoinInvite(admin.cookie)

		const first = await redeem({ token, newPlayerName: "Kuba" })
		const second = await redeem({ token, newPlayerName: "Kuba 2" })

		expect(first.status).toBe(200)
		const { user: kuba } = await first.json<{
			user: { id: string; playerId: string }
		}>()
		expect(await meOf(sessionCookieOf(first))).toEqual({
			user: {
				id: kuba.id,
				name: "Kuba",
				playerId: kuba.playerId,
				role: "member",
			},
		})
		expect(second.status).toBe(410)
		expect(await second.json()).toMatchObject({
			message: "This invite has already been used.",
		})
		expect(await accountChanges(kuba.id)).toEqual([
			expect.objectContaining({
				action: "join",
				summary: "New account: Kuba",
				actorUserId: kuba.id,
				actorName: "Kuba",
				before: null,
				after: null,
			}),
		])
	})

	it("expires after 7 days", async () => {
		const token = await createJoinInvite(admin.cookie)
		await db
			.update(invite)
			.set({ expiresAt: sql`${invite.expiresAt} - ${7 * DAY_MS}` })
			.where(eq(invite.id, await hashInviteToken(token)))

		const response = await redeem({ token, newPlayerName: "Pozdní" })

		expect(response.status).toBe(410)
		expect(await response.json()).toMatchObject({
			message: "This invite has expired.",
		})
	})

	it("refuses a player who already has an account and stays usable", async () => {
		const token = await createJoinInvite(admin.cookie)
		const adminAccount = await db
			.select()
			.from(user)
			.where(eq(user.id, admin.userId))
			.get()

		const refused = await redeem({ token, playerId: adminAccount!.playerId! })
		const retried = await redeem({ token, newPlayerName: "Vašek" })

		expect(refused.status).toBe(409)
		expect(await refused.json()).toMatchObject({
			message: "This player already has an account.",
		})
		expect(retried.status).toBe(200)
	})

	it("refuses a new player whose name is taken", async () => {
		await signInMember({ adminCookie: admin.cookie, name: "Tereza" })
		const token = await createJoinInvite(admin.cookie)

		const response = await redeem({ token, newPlayerName: "  tereza " })

		expect(response.status).toBe(409)
		expect(await response.json()).toMatchObject({
			message: "The name Tereza is taken.",
		})
	})

	it("needs exactly one of playerId and newPlayerName", async () => {
		const guest = await addGuest("Jirka")
		const token = await createJoinInvite(admin.cookie)

		const neither = await redeem({ token })
		const both = await redeem({
			token,
			playerId: guest.id,
			newPlayerName: "Jirka 2",
		})

		expect(neither.status).toBe(400)
		expect(both.status).toBe(400)
	})

	it("links the account to the guest player picked", async () => {
		const guest = await addGuest("Pepa")
		const token = await createJoinInvite(admin.cookie)

		const response = await redeem({ token, playerId: guest.id })

		expect(response.status).toBe(200)
		const me = await meOf(sessionCookieOf(response))
		expect(me.user).toMatchObject({ name: "Pepa", playerId: guest.id })
		expect(await db.$count(player, eq(player.nameKey, "pepa"))).toBe(1)
	})

	it("gives a raced guest to one invite and keeps the other unused", async () => {
		const guest = await addGuest("Dan")
		const tokens = [
			await createJoinInvite(admin.cookie),
			await createJoinInvite(admin.cookie),
		]

		const responses = await Promise.all(
			tokens.map((token) => redeem({ token, playerId: guest.id })),
		)

		expect(responses.map((r) => r.status).toSorted()).toEqual([200, 409])
		const lost = responses.findIndex((r) => r.status === 409)
		expect(await responses[lost]!.json()).toMatchObject({
			message: "This player already has an account.",
		})
		const retried = await redeem({
			token: tokens[lost]!,
			newPlayerName: "Dan Druhý",
		})
		expect(retried.status).toBe(200)
	})

	it("refuses a new name raced by another invite", async () => {
		const tokens = [
			await createJoinInvite(admin.cookie),
			await createJoinInvite(admin.cookie),
		]

		const responses = await Promise.all([
			redeem({ token: tokens[0]!, newPlayerName: "Eliška" }),
			redeem({ token: tokens[1]!, newPlayerName: " eliška " }),
		])

		expect(responses.map((r) => r.status).toSorted()).toEqual([200, 409])
		const lost = responses.findIndex((r) => r.status === 409)
		expect(await responses[lost]!.json()).toMatchObject({
			message: expect.stringMatching(/^The name [Ee]liška is taken\.$/),
		})
		const retried = await redeem({
			token: tokens[lost]!,
			newPlayerName: "Eliška Druhá",
		})
		expect(retried.status).toBe(200)
	})

	it("refuses an unknown token", async () => {
		const response = await redeem({ token: "nope", newPlayerName: "Nikdo" })

		expect(response.status).toBe(404)
	})
})

describe("invite preview", () => {
	it("lists only visible players without an account", async () => {
		const guest = await addGuest("Host")
		await db
			.insert(player)
			.values({ name: "Skrytý", nameKey: "skrytý", hiddenAt: Date.now() })
		await db
			.insert(player)
			.values({ name: "Smazaný", nameKey: "smazaný", deletedAt: Date.now() })
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Marek",
		})
		const token = await createJoinInvite(admin.cookie)

		const response = await previewOf(token)

		expect(response.status).toBe(200)
		const preview = await response.json<{
			kind: string
			players: { id: string; name: string }[]
		}>()
		expect(preview.kind).toBe("join")
		expect(preview.players).toContainEqual({ id: guest.id, name: "Host" })
		const listed = preview.players.map((p) => p.id)
		expect(listed).not.toContain(member.playerId)
		const names = preview.players.map((p) => p.name)
		expect(names).not.toContain("Skrytý")
		expect(names).not.toContain("Smazaný")
		const accounts = await db.select({ playerId: user.playerId }).from(user)
		for (const account of accounts) {
			expect(listed).not.toContain(account.playerId)
		}
	})

	it("reports a used invite", async () => {
		const token = await createJoinInvite(admin.cookie)
		await redeem({ token, newPlayerName: "Radek" })

		const response = await previewOf(token)

		expect(response.status).toBe(410)
	})
})

describe("admin", () => {
	it("refuses members and strangers the admin routes", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Filip",
		})
		const path = `/api/admin/users/${admin.userId}`

		const recovery = await apiRequest({
			path: `${path}/recovery-invite`,
			method: "POST",
			cookie: member.cookie,
		})
		const removal = await apiRequest({
			path: `${path}/remove-access`,
			method: "POST",
			cookie: member.cookie,
		})
		const anonymous = await apiRequest({
			path: `${path}/remove-access`,
			method: "POST",
		})

		expect(recovery.status).toBe(403)
		expect(removal.status).toBe(403)
		expect(anonymous.status).toBe(401)
	})

	it("removes access but keeps the player", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Ondra",
		})
		await db.insert(passkey).values({
			id: crypto.randomUUID(),
			publicKey: "public-key",
			userId: member.userId,
			credentialID: "credential",
			counter: 0,
			deviceType: "multiDevice",
			backedUp: true,
		})

		const response = await removeAccess(member.userId)

		expect(response.status).toBe(200)
		expect(await meOf(member.cookie)).toEqual({ user: null })
		expect(await db.$count(session, eq(session.userId, member.userId))).toBe(0)
		expect(await db.$count(passkey, eq(passkey.userId, member.userId))).toBe(0)
		const account = await db
			.select()
			.from(user)
			.where(eq(user.id, member.userId))
			.get()
		expect(account!.accessRemovedAt).toBeInstanceOf(Date)
		const kept = await db
			.select()
			.from(player)
			.where(eq(player.id, member.playerId))
			.get()
		expect(kept).toMatchObject({
			name: "Ondra",
			hiddenAt: null,
			deletedAt: null,
		})
		expect(await accountChanges(member.userId)).toEqual([
			expect.objectContaining({ action: "join" }),
			expect.objectContaining({
				action: "remove_access",
				summary: "Access removed: Ondra",
				actorUserId: admin.userId,
				actorName: "Admin",
			}),
		])
	})

	it("voids the unused invites tied to a removed user", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Hanka",
		})
		const recoveryToken = await createRecoveryInvite(member.userId)
		const joinToken = await createJoinInvite(member.cookie)

		await removeAccess(member.userId)
		const recovery = await redeem({ token: recoveryToken })
		const join = await redeem({ token: joinToken, newPlayerName: "Hančin" })

		expect(recovery.status).toBe(410)
		expect(await recovery.json()).toMatchObject({
			message: "This invite has already been used.",
		})
		expect(join.status).toBe(410)
		expect(await join.json()).toMatchObject({
			message: "This invite has already been used.",
		})
	})

	it("does not let the admin remove their own access", async () => {
		const response = await removeAccess(admin.userId)

		expect(response.status).toBe(400)
		expect(await meOf(admin.cookie)).toMatchObject({
			user: { id: admin.userId },
		})
	})

	it("restores a removed account through a recovery invite", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Lucie",
		})
		await removeAccess(member.userId)
		const token = await createRecoveryInvite(member.userId)

		const preview = await previewOf(token)
		const response = await redeem({ token, newPlayerName: "Ignorováno" })
		const again = await redeem({ token })

		expect(await preview.json()).toEqual({
			kind: "recovery",
			accountName: "Lucie",
		})
		expect(response.status).toBe(200)
		expect(await meOf(sessionCookieOf(response))).toEqual({
			user: {
				id: member.userId,
				name: "Lucie",
				playerId: member.playerId,
				role: "member",
			},
		})
		const account = await db
			.select()
			.from(user)
			.where(eq(user.id, member.userId))
			.get()
		expect(account!.accessRemovedAt).toBeNull()
		expect(await db.$count(player, eq(player.nameKey, "ignorováno"))).toBe(0)
		expect(again.status).toBe(410)
		expect(await accountChanges(member.userId)).toEqual([
			expect.objectContaining({ action: "join" }),
			expect.objectContaining({ action: "remove_access" }),
			expect.objectContaining({
				action: "recovery_invite",
				summary: "Recovery link created: Lucie",
				actorUserId: admin.userId,
				actorName: "Admin",
			}),
			expect.objectContaining({
				action: "recovery",
				summary: "Account restored: Lucie",
				actorUserId: member.userId,
				actorName: "Lucie",
			}),
		])
	})

	it("refuses a recovery invite for an unknown account", async () => {
		const response = await apiRequest({
			path: "/api/admin/users/nobody/recovery-invite",
			method: "POST",
			cookie: admin.cookie,
		})

		expect(response.status).toBe(404)
	})
})

describe("admin accounts list", () => {
	type ListedAccount = {
		id: string
		name: string
		playerId: string
		role: string
		accessRemovedAt: number | null
		passkeyCount: number
	}

	const listAccounts = async (cookie: string) => {
		const response = await apiRequest({ path: "/api/admin/users", cookie })
		expect(response.status).toBe(200)
		return response.json<ListedAccount[]>()
	}

	it("is refused to a member", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Zdeněk",
		})

		const response = await apiRequest({
			path: "/api/admin/users",
			cookie: member.cookie,
		})

		expect(response.status).toBe(403)
	})

	it("lists every account in Czech name order", async () => {
		const hugo = await signInMember({ adminCookie: admin.cookie, name: "Hugo" })
		const chrudos = await signInMember({
			adminCookie: admin.cookie,
			name: "Chrudoš",
		})
		const adminAccount = await db
			.select()
			.from(user)
			.where(eq(user.id, admin.userId))
			.get()

		const accounts = await listAccounts(admin.cookie)

		expect(accounts).toContainEqual({
			id: admin.userId,
			name: "Admin",
			playerId: adminAccount!.playerId,
			role: "admin",
			accessRemovedAt: null,
			passkeyCount: 0,
		})
		expect(accounts).toContainEqual({
			id: hugo.userId,
			name: "Hugo",
			playerId: hugo.playerId,
			role: "member",
			accessRemovedAt: null,
			passkeyCount: 0,
		})
		const ids = accounts.map((account) => account.id)
		expect(ids.indexOf(hugo.userId)).toBeLessThan(ids.indexOf(chrudos.userId))
		const names = accounts.map((account) => account.name)
		expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, "cs")))
		expect(accounts).toHaveLength(await db.$count(user))
	})

	it("counts each account's passkeys", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Ivo",
		})
		for (const credentialID of ["first", "second"]) {
			await db.insert(passkey).values({
				id: crypto.randomUUID(),
				publicKey: "public-key",
				userId: member.userId,
				credentialID,
				counter: 0,
				deviceType: "multiDevice",
				backedUp: true,
			})
		}

		const accounts = await listAccounts(admin.cookie)

		expect(accounts.find((a) => a.id === member.userId)).toMatchObject({
			passkeyCount: 2,
		})
	})

	it("shows when an account's access was removed", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Ivana",
		})
		await removeAccess(member.userId)
		const removed = await db
			.select()
			.from(user)
			.where(eq(user.id, member.userId))
			.get()

		const accounts = await listAccounts(admin.cookie)

		expect(accounts.find((a) => a.id === member.userId)).toMatchObject({
			accessRemovedAt: removed!.accessRemovedAt!.getTime(),
			passkeyCount: 0,
		})
	})
})

describe("session", () => {
	it("answers no user without a session", async () => {
		const response = await apiRequest({ path: "/api/me" })

		expect(await response.json()).toEqual({ user: null })
	})

	it("treats a user whose access was removed as signed out", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Bára",
		})
		await db
			.update(user)
			.set({ accessRemovedAt: new Date() })
			.where(eq(user.id, member.userId))

		const response = await apiRequest({
			path: "/api/invites",
			method: "POST",
			cookie: member.cookie,
		})

		expect(response.status).toBe(401)
		expect(await meOf(member.cookie)).toEqual({ user: null })
	})

	it("lasts 30 days and can start adding a discoverable passkey", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Šimon",
		})
		const stored = await db
			.select()
			.from(session)
			.where(eq(session.userId, member.userId))
			.get()

		const response = await apiRequest({
			path: "/api/auth/passkey/generate-register-options",
			cookie: member.cookie,
		})

		expect(
			stored!.expiresAt.getTime() - stored!.createdAt.getTime(),
		).toBeCloseTo(30 * DAY_MS, -4)
		expect(response.status).toBe(200)
		expect(await response.json()).toMatchObject({
			rp: { name: "Fotbálek", id: "localhost" },
			authenticatorSelection: { residentKey: "required" },
		})
	})

	it("can add a passkey from a session that is days old", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Starší",
		})
		await db
			.update(session)
			.set({ createdAt: new Date(Date.now() - 3 * DAY_MS) })
			.where(eq(session.userId, member.userId))

		const response = await apiRequest({
			path: "/api/auth/passkey/generate-register-options",
			cookie: member.cookie,
		})

		expect(response.status).toBe(200)
	})
})

describe("open invites", () => {
	type OpenInvite = {
		id: string
		kind: "join" | "recovery"
		creatorName: string
		targetName: string | null
		createdAt: number
		expiresAt: number
	}

	const TOO_MANY = "You have too many open invites. Cancel one first."

	const listOf = async (cookie: string) => {
		const response = await apiRequest({ path: "/api/invites", cookie })
		expect(response.status).toBe(200)
		return response.json<OpenInvite[]>()
	}

	const idOf = async (token: string) => hashInviteToken(token)

	const revoke = (cookie: string, id: string) =>
		apiRequest({ path: `/api/invites/${id}`, method: "DELETE", cookie })

	it("lets a recovery invite live 24 hours", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Obnovovaná",
		})
		const token = await createRecoveryInvite(member.userId)

		const stored = await db
			.select()
			.from(invite)
			.where(eq(invite.id, await idOf(token)))
			.get()

		expect(stored!.expiresAt - stored!.createdAt).toBe(DAY_MS)
	})

	it("caps a member at 5 open join invites, and a revoked one frees a place", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Zvoucí Hodně",
		})
		const used = await createJoinInvite(member.cookie)
		await redeem({ token: used, newPlayerName: "Pozvaný Hodně" })
		const tokens: string[] = []
		for (let index = 0; index < 5; index++) {
			tokens.push(await createJoinInvite(member.cookie))
		}

		const sixth = await apiRequest({
			path: "/api/invites",
			method: "POST",
			cookie: member.cookie,
		})
		expect(sixth.status).toBe(409)
		expect(await sixth.json()).toEqual({ message: TOO_MANY })
		expect(await accountChanges(member.userId)).toHaveLength(7)

		expect((await revoke(member.cookie, await idOf(tokens[0]!))).status).toBe(
			200,
		)
		const again = await apiRequest({
			path: "/api/invites",
			method: "POST",
			cookie: member.cookie,
		})
		expect(again.status).toBe(201)
	})

	it("lists a member's own open invites and every open invite to the admin", async () => {
		const eva = await signInMember({ adminCookie: admin.cookie, name: "Eva" })
		const ivan = await signInMember({ adminCookie: admin.cookie, name: "Ivan" })
		const evas = await createJoinInvite(eva.cookie)
		const ivans = await createJoinInvite(ivan.cookie)
		const spent = await createJoinInvite(eva.cookie)
		await redeem({ token: spent, newPlayerName: "Evin Host" })
		const recovery = await createRecoveryInvite(ivan.userId)

		const forEva = await listOf(eva.cookie)
		const forAdmin = await listOf(admin.cookie)

		expect(forEva).toEqual([
			{
				id: await idOf(evas),
				kind: "join",
				creatorName: "Eva",
				targetName: null,
				createdAt: expect.any(Number),
				expiresAt: expect.any(Number),
			},
		])
		const adminIds = forAdmin.map((listed) => listed.id)
		expect(adminIds).toContain(await idOf(evas))
		expect(adminIds).toContain(await idOf(ivans))
		expect(adminIds).not.toContain(await idOf(spent))
		expect(
			forAdmin.filter((listed) => listed.targetName === "Ivan"),
		).toMatchObject([
			{ id: await idOf(recovery), kind: "recovery", creatorName: "Admin" },
		])
		expect((await apiRequest({ path: "/api/invites" })).status).toBe(401)
	})

	it("lets only the creator or the admin revoke an invite, which then can't be used", async () => {
		const owner = await signInMember({
			adminCookie: admin.cookie,
			name: "Majitelka",
		})
		const other = await signInMember({
			adminCookie: admin.cookie,
			name: "Cizinec",
		})
		const first = await createJoinInvite(owner.cookie)
		const second = await createJoinInvite(owner.cookie)

		const byOther = await revoke(other.cookie, await idOf(first))
		const byOwner = await revoke(owner.cookie, await idOf(first))
		const byAdmin = await revoke(admin.cookie, await idOf(second))
		const missing = await revoke(admin.cookie, "missing")

		expect(byOther.status).toBe(403)
		expect(await byOther.json()).toEqual({
			message:
				"Only the person who made this invite or the admin can cancel it.",
		})
		expect(byOwner.status).toBe(200)
		expect(byAdmin.status).toBe(200)
		expect(missing.status).toBe(404)
		expect(await listOf(owner.cookie)).toEqual([])
		const redeemed = await redeem({ token: first, newPlayerName: "Pozdě" })
		expect(redeemed.status).toBe(410)
	})

	it("is previewed by POST and no longer by the token in the URL", async () => {
		const token = await createJoinInvite(admin.cookie)

		const posted = await previewOf(token)
		const inUrl = await apiRequest({ path: `/api/invites/${token}` })

		expect(posted.status).toBe(200)
		expect(await posted.json()).toMatchObject({ kind: "join" })
		expect(inUrl.status).toBe(404)
	})

	it("refuses oversized tokens and names", async () => {
		const token = await createJoinInvite(admin.cookie)
		const long = "x".repeat(201)

		const responses = [
			await previewOf(long),
			await redeem({ token: long, newPlayerName: "Někdo" }),
			await redeem({ token, newPlayerName: long }),
			await redeem({ token, playerId: "x".repeat(65) }),
		]

		for (const response of responses) {
			expect(response.status).toBe(400)
		}
		expect((await previewOf(token)).status).toBe(200)
	})
})
