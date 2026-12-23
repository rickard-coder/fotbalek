import {
	getOAuthApi,
	OAuthError,
	OAuthProvider,
	type OAuthProviderOptions,
} from "@cloudflare/workers-oauth-provider"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import type { ApiFetch } from "./agent-api"
import { CONNECTION_S, connectedUser, extendConnection } from "./connections"
import { serveMcp } from "./mcp"

export const MCP_PATH = "/mcp"
// The app's page that asks "may this agent act for you?".
export const CONNECT_PATH = "/propojit"
export const AGENT_SCOPE = "fotbalek"

// What a token carries: whose agent it is, and which of their connections.
export type AgentProps = { userId: string; agentId: string }

const ACCESS_TOKEN_S = 60 * 60
// Anyone may register a client, so what it may leave behind is kept small.
const MAX_CLIENT_METADATA = 4096

type GrantedParams = { env: Env; userId: string }
type OptionsParams = { env: Env; fetchApi: ApiFetch }

const noApi: ApiFetch = () => new Response(null, { status: 404 })

const optionsFor = ({
	env,
	fetchApi,
}: OptionsParams): OAuthProviderOptions<Env> => {
	const { origin } = new URL(env.APP_URL)
	return {
		apiRoute: MCP_PATH,
		apiHandler: {
			fetch: async (request, handlerEnv, ctx) => {
				const { userId, agentId } = ctx.props as AgentProps
				const db = getDb(handlerEnv)
				const user = await connectedUser({ db, userId, id: agentId })
				if (!user) return new Response(null, { status: 401 })
				return serveMcp({
					request,
					env: handlerEnv,
					ctx,
					user,
					fetchApi,
				})
			},
		},
		defaultHandler: { fetch: () => new Response(null, { status: 404 }) },
		authorizeEndpoint: CONNECT_PATH,
		tokenEndpoint: "/oauth/token",
		clientRegistrationEndpoint: "/oauth/register",
		clientIdMetadataDocumentEnabled: true,
		scopesSupported: [AGENT_SCOPE],
		requiredScopes: [AGENT_SCOPE],
		resourceMetadata: {
			resource: `${origin}${MCP_PATH}`,
			authorization_servers: [origin],
			resource_name: "Fotbálek",
		},
		accessTokenTTL: ACCESS_TOKEN_S,
		refreshTokenTTL: CONNECTION_S,
		refreshTokenIdleTTL: CONNECTION_S,
		// Every new token, the first one included, needs a connection that still stands.
		tokenExchangeCallback: async ({ props, env: tokenEnv }) => {
			const { userId, agentId } = props as AgentProps
			const connection = { db: getDb(tokenEnv), userId, id: agentId }
			if (!(await connectedUser(connection))) {
				throw new OAuthError("invalid_grant", {
					description: "This agent is no longer connected",
				})
			}
			await extendConnection(connection)
		},
		clientRegistrationTTL: CONNECTION_S,
		clientRegistrationCallback: ({ clientMetadata }) =>
			JSON.stringify(clientMetadata).length > MAX_CLIENT_METADATA
				? { description: "Client metadata is too long" }
				: undefined,
	}
}

// Serves the MCP endpoint, its discovery documents, client registration and tokens.
export const oauthProvider = (params: OptionsParams) =>
	new OAuthProvider<Env>(optionsFor(params))

// Consent, and the list of a user's connected agents.
export const oauthApi = (env: Env) =>
	getOAuthApi(optionsFor({ env, fetchApi: noApi }), env)

// The connections of a user that still hold a grant.
export const grantedAgentIds = async ({ env, userId }: GrantedParams) => {
	const oauth = oauthApi(env)
	const ids = new Set<string>()
	let cursor: string | undefined
	do {
		const page = await oauth.listUserGrants(userId, { cursor })
		for (const { metadata } of page.items) {
			ids.add((metadata as Pick<AgentProps, "agentId">).agentId)
		}
		cursor = page.cursor
	} while (cursor)
	return ids
}
