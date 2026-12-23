import {
	getOAuthApi,
	OAuthProvider,
	type OAuthProviderOptions,
} from "@cloudflare/workers-oauth-provider"
import { findAccount } from "../auth/find-account"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import type { ApiFetch } from "./agent-api"
import { serveMcp } from "./mcp"

export const MCP_PATH = "/mcp"
// The app's page that asks "may this agent act for you?".
export const CONNECT_PATH = "/propojit"
export const AGENT_SCOPE = "fotbalek"

type AgentProps = { userId: string }

const ACCESS_TOKEN_S = 60 * 60
// Slides with use, like a browser session: an agent unused for 30 days signs in again.
const REFRESH_TOKEN_S = 30 * 24 * 60 * 60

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
				const { userId } = ctx.props as AgentProps
				const account = await findAccount({ db: getDb(handlerEnv), userId })
				// Losing access to Fotbálek cuts off the person's agents at once.
				if (!account || account.accessRemovedAt) {
					return new Response(null, { status: 401 })
				}
				const { id, name, playerId, role } = account
				return serveMcp({
					request,
					env: handlerEnv,
					ctx,
					user: { id, name, playerId, role },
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
		refreshTokenTTL: REFRESH_TOKEN_S,
		refreshTokenIdleTTL: REFRESH_TOKEN_S,
	}
}

// Serves the MCP endpoint, its discovery documents, client registration and tokens.
export const oauthProvider = (params: OptionsParams) =>
	new OAuthProvider<Env>(optionsFor(params))

// Consent, and the list of a user's connected agents.
export const oauthApi = (env: Env) =>
	getOAuthApi(optionsFor({ env, fetchApi: noApi }), env)
