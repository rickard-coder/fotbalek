import { env, exports } from "cloudflare:workers"
import { apiRequest } from "./test-app"

type ConnectAgentParams = { cookie: string; clientName?: string }
type CallToolParams = {
	token: string
	name: string
	args?: Record<string, unknown>
}
type McpRequestParams = { token?: string; method: string; params?: unknown }
type DecideParams = { cookie: string; handle: string; approve: boolean }
type Tokens = { access_token: string; refresh_token: string }
type ToolResult = { content: { text: string }[]; isError?: boolean }

const REDIRECT_URI = "http://localhost:9999/callback"

const base64Url = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
	btoa(String.fromCharCode(...new Uint8Array(bytes)))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "")

export const oauthRequest = (path: string, init?: RequestInit) =>
	exports.default.fetch(new URL(path, env.APP_URL), init)

export const registerClient = async (clientName = "Test agent") => {
	const response = await oauthRequest("/oauth/register", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			client_name: clientName,
			redirect_uris: [REDIRECT_URI],
			token_endpoint_auth_method: "none",
		}),
	})
	if (!response.ok) throw new Error(await response.text())
	return (await response.json<{ client_id: string }>()).client_id
}

// The query string an agent opens the consent page with, and its PKCE secret.
export const authorizeSearch = async (clientId: string) => {
	const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)))
	const challenge = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(verifier),
	)
	const search = `?${new URLSearchParams({
		response_type: "code",
		client_id: clientId,
		redirect_uri: REDIRECT_URI,
		code_challenge: base64Url(challenge),
		code_challenge_method: "S256",
		state: "test-state",
		scope: "fotbalek",
		resource: new URL("/mcp", env.APP_URL).href,
	})}`
	return { search, verifier }
}

export const openConsent = async (params: {
	cookie: string
	search: string
}) => {
	const response = await apiRequest({
		path: "/api/agents/consent",
		method: "POST",
		cookie: params.cookie,
		body: { search: params.search },
	})
	const bound = response.headers
		.getSetCookie()
		.map((header) => header.split(";")[0])
	return { response, cookie: [params.cookie, ...bound].join("; ") }
}

// Answers the consent page as the person signed in with this cookie.
export const decideConsent = async ({
	cookie,
	handle,
	approve,
}: DecideParams) => {
	const me = await apiRequest({ path: "/api/me", cookie })
	const { user } = await me.json<{ user: { id: string } }>()
	return apiRequest({
		path: "/api/agents/consent/decision",
		method: "POST",
		cookie,
		body: { handle, approve, userId: user.id },
	})
}

const requestTokens = (body: Record<string, string>) =>
	oauthRequest("/oauth/token", {
		method: "POST",
		body: new URLSearchParams(body),
	})

// The whole sign-in an agent goes through, down to its tokens.
export const connectClient = async ({
	cookie,
	clientName,
}: ConnectAgentParams) => {
	const clientId = await registerClient(clientName)
	const { search, verifier } = await authorizeSearch(clientId)
	const consent = await openConsent({ cookie, search })
	const { handle } = await consent.response.json<{ handle: string }>()
	const decided = await decideConsent({
		cookie: consent.cookie,
		handle,
		approve: true,
	})
	if (!decided.ok) throw new Error(await decided.text())
	const { redirectTo } = await decided.json<{ redirectTo: string }>()
	const issued = await requestTokens({
		grant_type: "authorization_code",
		code: new URL(redirectTo).searchParams.get("code")!,
		client_id: clientId,
		redirect_uri: REDIRECT_URI,
		code_verifier: verifier,
	})
	if (!issued.ok) throw new Error(await issued.text())
	const { access_token, refresh_token } = await issued.json<Tokens>()
	return {
		token: access_token,
		refresh: () =>
			requestTokens({
				grant_type: "refresh_token",
				refresh_token,
				client_id: clientId,
			}),
		// What an agent does when it is signed out on its own side.
		signOut: () => requestTokens({ token: refresh_token, client_id: clientId }),
	}
}

export const connectAgent = async (params: ConnectAgentParams) =>
	(await connectClient(params)).token

export const mcpRequest = ({ token, method, params }: McpRequestParams) =>
	oauthRequest("/mcp", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
			"mcp-protocol-version": "2025-06-18",
			...(token && { authorization: `Bearer ${token}` }),
		},
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
	})

// The JSON-RPC result, whether it came as JSON or as an event stream.
export const mcpResult = async <Result>(params: McpRequestParams) => {
	const response = await mcpRequest(params)
	const text = await response.text()
	const data = text.startsWith("{")
		? text
		: text
				.split("\n")
				.find((line) => line.startsWith("data: {"))
				?.slice(6)
	const message = JSON.parse(data ?? "null") as {
		result?: Result
		error?: { message: string }
	} | null
	if (!message?.result) throw new Error(`HTTP ${response.status}: ${text}`)
	return message.result
}

const toolResult = ({ token, name, args = {} }: CallToolParams) =>
	mcpResult<ToolResult>({
		token,
		method: "tools/call",
		params: { name, arguments: args },
	})

// What a tool answered; a refusal throws, so a test can't miss one.
export const callTool = async <Result>(params: CallToolParams) => {
	const { content, isError } = await toolResult(params)
	if (isError) throw new Error(content[0]!.text)
	return JSON.parse(content[0]!.text) as Result
}

// The message a tool refused with.
export const refusedTool = async (params: CallToolParams) => {
	const { content, isError } = await toolResult(params)
	if (!isError) throw new Error(`Not refused: ${content[0]!.text}`)
	return content[0]!.text
}
