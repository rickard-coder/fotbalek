import type { SessionUser } from "./auth/require-user"

export type Env = {
	DB: D1Database
	// The built app, for the paths the Worker answers before the static files.
	ASSETS: Fetcher
	BETTER_AUTH_SECRET: string
	APP_URL: string
	// Only for creating the first admin; delete the secret once there is one.
	SETUP_TOKEN?: string
	// Bearer token of the scoring device over the table; without it the table routes are off.
	TABLE_TOKEN?: string
	// Agents' sign-ins (MCP): their tokens, client registrations and open consent pages.
	OAUTH_KV: KVNamespace
	// Set only inside the Worker, for a request an agent's tool makes: whose agent it is.
	AGENT_USER?: SessionUser
	// Workers Rate Limiting; a missing binding turns its limit off.
	AUTH_LIMITER?: RateLimit
	WRITE_LIMITER?: RateLimit
	REGISTER_LIMITER?: RateLimit
}
