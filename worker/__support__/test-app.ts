import { applyD1Migrations, env } from "cloudflare:test"

export const applyTestMigrations = () =>
	applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
