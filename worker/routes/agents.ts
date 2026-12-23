import {
	AuthorizationError,
	CimdFetchError,
} from "@cloudflare/workers-oauth-provider"
import { Hono } from "hono"
import { z } from "zod"
import { connect, disconnect, listConnections } from "../agents/connections"
import {
	AGENT_SCOPE,
	type AgentProps,
	CONNECT_PATH,
	grantedAgentIds,
	oauthApi,
} from "../agents/oauth"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { Refusal } from "../refusal"
import { idInput } from "../services/input-bounds"
import { validated } from "../validated"

export const CONNECT_INVALID =
	"This request is invalid or has expired. Connect again from the agent."

export const OTHER_ACCOUNT =
	"Someone else has signed in here since. Check the account and confirm again."

// The page's own query string, as the agent opened it.
const consentInput = z.object({ search: z.string().startsWith("?").max(8000) })
const decisionInput = z.object({
	handle: z.string().min(1).max(500),
	approve: z.boolean(),
	// The account the page named. Another tab may have signed in as someone else since.
	userId: idInput,
})

const orRefuse = async <Result>(work: Promise<Result>) => {
	try {
		return await work
	} catch (error) {
		if (
			error instanceof AuthorizationError ||
			error instanceof CimdFetchError
		) {
			throw new Refusal(400, CONNECT_INVALID)
		}
		throw error
	}
}

const cookiesOf = (headers: Headers) => headers.getSetCookie()

export const agents = new Hono<{ Bindings: Env }>()
	.get("/", requireUser, async (c) => {
		const userId = c.var.user.id
		return c.json(
			await listConnections({
				db: getDb(c.env),
				userId,
				grantedIds: grantedAgentIds({ env: c.env, userId }),
			}),
		)
	})
	.delete("/:id", requireUser, async (c) => {
		await disconnect({
			db: getDb(c.env),
			userId: c.var.user.id,
			id: c.req.param("id"),
		})
		return c.json({ ok: true })
	})
	// What the consent page shows. The request itself stays on the server; the
	// page gets a one-time handle bound to this browser by a cookie.
	.post(
		"/consent",
		requireUser,
		validated({ target: "json", schema: consentInput }),
		async (c) => {
			const oauth = oauthApi(c.env)
			const url = new URL(CONNECT_PATH, c.env.APP_URL)
			url.search = c.req.valid("json").search
			const { request, described } = await orRefuse(
				oauth.parseAuthRequest(new Request(url)).then(async (request) => ({
					request,
					described: await oauth.describeConsent(request),
				})),
			)
			const { handle, headers } = await oauth.beginConsent(request)
			for (const cookie of cookiesOf(headers)) {
				c.header("set-cookie", cookie, { append: true })
			}
			const { clientName, clientDomain, redirectHost, redirectIsLoopback } =
				described
			return c.json({
				handle,
				clientName,
				clientDomain: clientDomain ?? null,
				redirectHost,
				redirectIsLoopback,
			})
		},
	)
	.post(
		"/consent/decision",
		requireUser,
		validated({ target: "json", schema: decisionInput }),
		async (c) => {
			const oauth = oauthApi(c.env)
			const { handle, approve, userId } = c.req.valid("json")
			if (userId !== c.var.user.id) throw new Refusal(409, OTHER_ACCOUNT)
			if (!approve) {
				const denied = await orRefuse(oauth.denyConsent(c.req.raw, handle))
				for (const cookie of cookiesOf(denied.headers)) {
					c.header("set-cookie", cookie, { append: true })
				}
				return c.json({ redirectTo: denied.redirectTo })
			}
			const scope = [AGENT_SCOPE]
			const approved = await orRefuse(
				oauth.approveConsent(c.req.raw, handle, { scope }),
			)
			const { clientId, clientName } = await orRefuse(
				oauth.describeConsent(approved.request),
			)
			const agentId = await connect({
				db: getDb(c.env),
				userId,
				clientId,
				clientName,
			})
			const { redirectTo } = await orRefuse(
				oauth.completeAuthorization({
					request: approved.request,
					userId,
					metadata: { agentId },
					scope,
					props: { userId, agentId } satisfies AgentProps,
				}),
			)
			for (const cookie of cookiesOf(approved.headers)) {
				c.header("set-cookie", cookie, { append: true })
			}
			return c.json({ redirectTo })
		},
	)
