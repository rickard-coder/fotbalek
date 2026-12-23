import { env } from "cloudflare:workers"
import { beforeAll, describe, expect, it } from "vitest"
import {
	callTool,
	connectAgent,
	mcpRequest,
	refusedTool,
} from "../../__support__/test-agent"
import {
	apiRequest,
	applyTestMigrations,
	inviteTokenOf,
	redeem,
	signInAdmin,
	signInMember,
} from "../../__support__/test-app"
import { getDb } from "../../db/get-db"
import { passkey } from "../../db/schema"
import { REVOKE_ONLY } from "../../services/revoke-invite"

type Invite = { id: string; kind: string; creatorName: string }
type Passkey = { id: string; name: string | null; createdAt: string }
type Agent = { id: string; name: string; connectedAt: string }

let admin: Awaited<ReturnType<typeof signInAdmin>>
let member: Awaited<ReturnType<typeof signInMember>>
let adminToken: string
let token: string

type AddPasskeyParams = { id: string; createdAt: number; userId?: string }

const addPasskey = ({
	id,
	createdAt,
	userId = member.userId,
}: AddPasskeyParams) =>
	getDb(env)
		.insert(passkey)
		.values({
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

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
	adminToken = await connectAgent({ cookie: admin.cookie })
	token = await connectAgent({ cookie: member.cookie, clientName: "Mine" })
})

describe("get_me", () => {
	it("says whose agent this is", async () => {
		expect(await callTool({ token, name: "get_me" })).toEqual({
			id: member.userId,
			name: "Petr",
			playerId: member.playerId,
			role: "member",
		})
	})
})

describe("invites", () => {
	it("are created with a link that works once and is not listed again", async () => {
		const { url } = await callTool<{ url: string }>({
			token,
			name: "create_invite",
		})
		const listed = await callTool<Invite[]>({ token, name: "list_invites" })

		expect(listed).toMatchObject([{ kind: "join", creatorName: "Petr" }])
		expect(JSON.stringify(listed)).not.toContain(inviteTokenOf(url))
		const joined = await redeem({
			token: inviteTokenOf(url),
			newPlayerName: "Nová",
		})
		expect(joined.status).toBe(200)
		expect(await callTool({ token, name: "list_invites" })).toEqual([])
	})

	it("are revoked by their creator or the admin only", async () => {
		await callTool({ token: adminToken, name: "create_invite" })
		const { url } = await callTool<{ url: string }>({
			token,
			name: "create_invite",
		})
		const all = await callTool<Invite[]>({
			token: adminToken,
			name: "list_invites",
		})
		const idBy = (name: string) =>
			all.find(({ creatorName }) => creatorName === name)!.id

		expect(all).toHaveLength(2)
		expect(
			await refusedTool({
				token,
				name: "revoke_invite",
				args: { inviteId: idBy("Admin") },
			}),
		).toBe(REVOKE_ONLY)
		expect(
			await callTool({
				token,
				name: "revoke_invite",
				args: { inviteId: idBy("Petr") },
			}),
		).toEqual({ openInvites: [] })
		const late = await redeem({
			token: inviteTokenOf(url),
			newPlayerName: "Pozdě",
		})
		expect(late.status).toBe(410)
	})
})

describe("passkeys", () => {
	const name = "delete_passkey"

	it("are listed without key material and deleted, the last one only when confirmed", async () => {
		await addPasskey({ id: "phone", createdAt: 1_000 })
		await addPasskey({ id: "laptop", createdAt: 2_000 })

		expect(await callTool({ token, name: "list_passkeys" })).toEqual([
			{ id: "phone", name: "Petr", createdAt: "1970-01-01T00:00:01.000Z" },
			{ id: "laptop", name: "Petr", createdAt: "1970-01-01T00:00:02.000Z" },
		] satisfies Passkey[])
		expect(
			await callTool({ token, name, args: { passkeyId: "phone" } }),
		).toMatchObject({ passkeys: [{ id: "laptop" }] })

		expect(
			await refusedTool({ token, name, args: { passkeyId: "laptop" } }),
		).toContain("confirmDeletingLast")
		expect(await callTool({ token, name: "list_passkeys" })).toHaveLength(1)
		expect(
			await callTool({
				token,
				name,
				args: { passkeyId: "laptop", confirmDeletingLast: true },
			}),
		).toEqual({ passkeys: [] })
	})

	it("refuse an unknown id", async () => {
		expect(
			await refusedTool({ token, name, args: { passkeyId: "nope" } }),
		).toBe("This passkey doesn't exist.")
	})
})

describe("sign_out_devices", () => {
	it("signs the browsers out and leaves the agent connected", async () => {
		const leaver = await signInMember({
			adminCookie: admin.cookie,
			name: "Odhlášená",
		})
		const agent = await connectAgent({ cookie: leaver.cookie })

		expect(await callTool({ token: agent, name: "sign_out_devices" })).toEqual({
			signedOut: 1,
		})
		const me = await apiRequest({ path: "/api/me", cookie: leaver.cookie })
		expect(await me.json()).toEqual({ user: null })
		expect(await callTool({ token: agent, name: "get_me" })).toMatchObject({
			name: "Odhlášená",
		})
	})
})

describe("the admin, whom nobody could let back in", () => {
	it("keeps the last passkey, and the session while there is none", async () => {
		expect(
			await refusedTool({ token: adminToken, name: "sign_out_devices" }),
		).toContain("The admin has no passkey")

		await addPasskey({ id: "only", createdAt: 1_000, userId: admin.userId })
		expect(
			await refusedTool({
				token: adminToken,
				name: "delete_passkey",
				args: { passkeyId: "only", confirmDeletingLast: true },
			}),
		).toContain("the admin's last passkey")
		expect(
			await callTool({ token: adminToken, name: "list_passkeys" }),
		).toHaveLength(1)
	})
})

describe("connected agents", () => {
	const name = "disconnect_agent"

	it("are listed and disconnected by their own user only", async () => {
		const phone = await connectAgent({
			cookie: member.cookie,
			clientName: "Phone",
		})
		const agents = await callTool<Agent[]>({
			token,
			name: "list_connected_agents",
		})
		const { id } = agents.find((agent) => agent.name === "Phone")!

		expect(agents.map((agent) => agent.name).toSorted()).toEqual([
			"Mine",
			"Phone",
		])
		expect(
			await refusedTool({ token: adminToken, name, args: { agentId: id } }),
		).toBe("This agent is no longer connected.")
		expect(
			await callTool({ token, name, args: { agentId: id } }),
		).toMatchObject({ agents: [{ name: "Mine" }] })
		expect(
			(await mcpRequest({ token: phone, method: "tools/list" })).status,
		).toBe(401)
	})
})
