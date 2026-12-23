import { hc } from "hono/client"
import type { SessionUser } from "../auth/require-user"
import type { Env } from "../env"
import type { AppType } from "../index"

export type ApiFetch = (
	request: Request,
	env: Env,
	ctx: ExecutionContext,
) => Response | Promise<Response>

type CreateAgentApiParams = {
	fetchApi: ApiFetch
	env: Env
	ctx: ExecutionContext
	user: SessionUser
}

// The app's own API, called inside the Worker on behalf of the agent's user, so
// a tool passes the same validation, permissions and history as a button does.
export const createAgentApi = ({
	fetchApi,
	env,
	ctx,
	user,
}: CreateAgentApiParams) => {
	const { origin } = new URL(env.APP_URL)
	return hc<AppType>(origin, {
		headers: { origin },
		fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
			fetchApi(new Request(input, init), { ...env, AGENT_USER: user }, ctx),
	}).api
}

export type AgentApi = ReturnType<typeof createAgentApi>

// A refusal the agent is meant to read: the API's own message, or a tool's.
export class ToolRefusal extends Error {}

type ApiResponse<Body> = {
	ok: boolean
	status: number
	json(): Promise<Body>
}

// The body of a successful answer; a refused one becomes a ToolRefusal.
export const read = async <Body>(
	pending: Promise<ApiResponse<Body>>,
): Promise<Body> => {
	const response = await pending
	if (response.ok) return response.json()
	const body = (await response.json().catch(() => null)) as {
		message?: string
	} | null
	throw new ToolRefusal(body?.message ?? `HTTP ${response.status}`)
}
