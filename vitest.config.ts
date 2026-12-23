import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin"
import { defineConfig } from "vitest/config"

const UNLIMITED = (namespace_id: string) => ({
	namespace_id,
	simple: { limit: 1_000_000, period: 60 as const },
})

export default defineConfig(async () => ({
	test: { testTimeout: 20_000 },
	plugins: [
		cloudflareTest({
			wrangler: { configPath: "./wrangler.jsonc" },
			miniflare: {
				bindings: {
					SETUP_TOKEN: "test-setup-token",
					TABLE_TOKEN: "test-table-token",
					BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
					APP_URL: "http://localhost:8787",
					TEST_MIGRATIONS: await readD1Migrations("./migrations"),
				},
				// Every test request comes from the same address; the limits get their own tests.
				ratelimits: {
					AUTH_LIMITER: UNLIMITED("1001"),
					WRITE_LIMITER: UNLIMITED("1002"),
					REGISTER_LIMITER: UNLIMITED("1003"),
				},
			},
		}),
	],
}))
