export type Env = {
	DB: D1Database
	BETTER_AUTH_SECRET: string
	APP_URL: string
	SETUP_TOKEN: string
	// Workers Rate Limiting; a missing binding turns its limit off.
	AUTH_LIMITER?: RateLimit
	WRITE_LIMITER?: RateLimit
}
