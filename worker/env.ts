export type Env = {
	DB: D1Database
	BETTER_AUTH_SECRET: string
	APP_URL: string
	// Only for creating the first admin; delete the secret once there is one.
	SETUP_TOKEN?: string
	// Bearer token of the scoring device over the table; without it the table routes are off.
	TABLE_TOKEN?: string
	// Workers Rate Limiting; a missing binding turns its limit off.
	AUTH_LIMITER?: RateLimit
	WRITE_LIMITER?: RateLimit
}
