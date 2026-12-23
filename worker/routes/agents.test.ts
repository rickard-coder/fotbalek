import { createExecutionContext } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import {
	authorizeSearch,
	callTool,
	connectAgent,
	connectClient,
	decideConsent,
	mcpRequest,
	mcpResult,
	oauthRequest,
	openConsent,
	registerClient,
} from "../__support__/test-agent"
import {
	apiRequest,
	applyTestMigrations,
	inviteTokenOf,
	redeem,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { getDb } from "../db/get-db"
import { agent } from "../db/schema"
import worker from "../index"

type Connection = { id: string; name: string; connectedAt: number }

let admin: Awaited<ReturnType<typeof signInAdmin>>
let member: Awaited<ReturnType<typeof signInMember>>

const connectionsOf = async (cookie: string) =>
	(await apiRequest({ path: "/api/agents", cookie })).json<Connection[]>()

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
	member = await signInMember({ adminCookie: admin.cookie, name: "Petr" })
})

describe("an agent without a token", () => {
	it("is told where to sign in", async () => {
		const response = await mcpRequest({ method: "tools/list" })

		expect(response.status).toBe(401)
		const metadataUrl = /resource_metadata="([^"]+)"/.exec(
			response.headers.get("www-authenticate") ?? "",
		)![1]!
		const { resource, authorization_servers } = await (
			await oauthRequest(metadataUrl)
		).json<{ resource: string; authorization_servers: string[] }>()
		expect(resource).toBe(new URL("/mcp", env.APP_URL).href)
		const server = await (
			await oauthRequest(
				`${authorization_servers[0]}/.well-known/oauth-authorization-server`,
			)
		).json<Record<string, string>>()
		expect(server.authorization_endpoint).toBe(
			new URL("/propojit", env.APP_URL).href,
		)
		expect(server.registration_endpoint).toBe(
			new URL("/oauth/register", env.APP_URL).href,
		)
	})

	it("is refused with a made-up token", async () => {
		const response = await mcpRequest({ token: "a:b:c", method: "tools/list" })

		expect(response.status).toBe(401)
	})
})

describe("consent", () => {
	it("needs a signed-in user", async () => {
		const { search } = await authorizeSearch(await registerClient())
		const response = await apiRequest({
			path: "/api/agents/consent",
			method: "POST",
			body: { search },
		})

		expect(response.status).toBe(401)
	})

	it("says who asks and where the access goes", async () => {
		const { search } = await authorizeSearch(await registerClient("Claude"))
		const { response } = await openConsent({ cookie: member.cookie, search })

		expect(await response.json()).toEqual({
			handle: expect.any(String),
			clientName: "Claude",
			clientDomain: null,
			redirectHost: "localhost",
			redirectIsLoopback: true,
		})
	})

	it("refuses an unknown client", async () => {
		const { search } = await authorizeSearch("nobody")
		const { response } = await openConsent({ cookie: member.cookie, search })

		expect(response.status).toBe(400)
	})

	it("refuses a handle opened in another browser", async () => {
		const { search } = await authorizeSearch(await registerClient())
		const { response } = await openConsent({ cookie: member.cookie, search })
		const { handle } = await response.json<{ handle: string }>()
		const decided = await decideConsent({
			cookie: member.cookie,
			handle,
			approve: true,
		})

		expect(decided.status).toBe(400)
	})

	it("connects only the account the page named", async () => {
		const { search } = await authorizeSearch(await registerClient())
		const consent = await openConsent({ cookie: member.cookie, search })
		const { handle } = await consent.response.json<{ handle: string }>()
		// Another tab signed in as the admin in the meantime.
		const decided = await apiRequest({
			path: "/api/agents/consent/decision",
			method: "POST",
			cookie: consent.cookie.replace(member.cookie, admin.cookie),
			body: { handle, approve: true, userId: member.userId },
		})

		expect(decided.status).toBe(409)
		expect(await connectionsOf(admin.cookie)).toEqual([])
	})

	it("sends the agent away empty-handed when declined", async () => {
		const { search } = await authorizeSearch(await registerClient())
		const consent = await openConsent({ cookie: member.cookie, search })
		const { handle } = await consent.response.json<{ handle: string }>()
		const decided = await decideConsent({
			cookie: consent.cookie,
			handle,
			approve: false,
		})
		const { redirectTo } = await decided.json<{ redirectTo: string }>()

		const { searchParams } = new URL(redirectTo)
		expect(searchParams.get("error")).toBe("access_denied")
		expect(searchParams.has("code")).toBe(false)
	})
})

describe("a connected agent", () => {
	it("knows whose agent it is and calls tools", async () => {
		const token = await connectAgent({ cookie: member.cookie })
		const { instructions } = await mcpResult<{ instructions: string }>({
			token,
			method: "initialize",
			params: {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "test", version: "1" },
			},
		})
		const players = await callTool<{ name: string }[]>({
			token,
			name: "list_players",
		})

		expect(instructions).toContain("You act as Petr")
		expect(players.map(({ name }) => name).toSorted()).toEqual([
			"Admin",
			"Petr",
		])
	})

	it("is listed for its user only, until disconnected", async () => {
		const token = await connectAgent({
			cookie: member.cookie,
			clientName: "Phone",
		})
		const mine = await connectionsOf(member.cookie)
		const phone = mine.find(({ name }) => name === "Phone")!

		expect(Math.abs(phone.connectedAt - Date.now())).toBeLessThan(60_000)
		expect(await connectionsOf(admin.cookie)).toEqual([])

		const byOther = await apiRequest({
			path: `/api/agents/${phone.id}`,
			method: "DELETE",
			cookie: admin.cookie,
		})
		expect(byOther.status).toBe(404)
		expect((await mcpRequest({ token, method: "tools/list" })).status).toBe(200)

		await apiRequest({
			path: `/api/agents/${phone.id}`,
			method: "DELETE",
			cookie: member.cookie,
		})
		expect((await mcpRequest({ token, method: "tools/list" })).status).toBe(401)
	})

	it("gets new tokens while connected and none after", async () => {
		const { refresh } = await connectClient({
			cookie: member.cookie,
			clientName: "Laptop",
		})
		const refreshed = await refresh()
		expect(refreshed.status).toBe(200)
		const { access_token: token } = await refreshed.json<{
			access_token: string
		}>()
		expect((await mcpRequest({ token, method: "tools/list" })).status).toBe(200)

		const { id } = (await connectionsOf(member.cookie)).find(
			({ name }) => name === "Laptop",
		)!
		await apiRequest({
			path: `/api/agents/${id}`,
			method: "DELETE",
			cookie: member.cookie,
		})

		const refused = await refresh()
		expect(refused.status).toBe(400)
		expect(await refused.json()).toMatchObject({ error: "invalid_grant" })
	})

	it("is no longer listed after it signs out by itself", async () => {
		const { token, signOut } = await connectClient({
			cookie: member.cookie,
			clientName: "Tablet",
		})
		const listed = async () =>
			(await connectionsOf(member.cookie)).some(({ name }) => name === "Tablet")
		// Long enough ago for KV to have caught up.
		await getDb(env)
			.update(agent)
			.set({ createdAt: Date.now() - 60 * 60 * 1000 })
			.where(eq(agent.clientName, "Tablet"))
		expect(await listed()).toBe(true)

		expect((await signOut()).status).toBe(200)

		expect(await listed()).toBe(false)
		expect((await mcpRequest({ token, method: "tools/list" })).status).toBe(401)
	})

	it("loses access together with its user, also after a recovery", async () => {
		const leaver = await signInMember({
			adminCookie: admin.cookie,
			name: "Odchozí",
		})
		const { token, refresh } = await connectClient({ cookie: leaver.cookie })
		const asAdmin = (action: string) =>
			apiRequest({
				path: `/api/admin/users/${leaver.userId}/${action}`,
				method: "POST",
				cookie: admin.cookie,
			})
		const status = async () =>
			(await mcpRequest({ token, method: "tools/list" })).status
		await asAdmin("remove-access")
		expect(await status()).toBe(401)

		const recovery = await asAdmin("recovery-invite")
		const { url } = await recovery.json<{ url: string }>()
		expect((await redeem({ token: inviteTokenOf(url) })).status).toBe(200)

		expect(await status()).toBe(401)
		expect((await refresh()).status).toBe(400)
	})
})

describe("client registration", () => {
	const register = (client_name: string) =>
		oauthRequest("/oauth/register", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				client_name,
				redirect_uris: ["http://localhost:9999/callback"],
			}),
		})

	it("refuses oversized metadata, which would be stored", async () => {
		expect((await register("x".repeat(5000))).status).toBe(400)
	})

	it("has its own limit", async () => {
		const response = await worker.fetch(
			new Request(new URL("/oauth/register", env.APP_URL), { method: "POST" }),
			{ ...env, REGISTER_LIMITER: { limit: async () => ({ success: false }) } },
			createExecutionContext(),
		)

		expect(response.status).toBe(429)
	})
})
