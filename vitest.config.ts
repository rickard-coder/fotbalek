import {
	cloudflareTest,
	readD1Migrations,
} from "@cloudflare/vitest-pool-workers"
import { defineConfig } from "vitest/config"

export default defineConfig(async () => ({
	plugins: [
		cloudflareTest({
			wrangler: { configPath: "./wrangler.jsonc" },
			miniflare: {
				bindings: {
					SETUP_TOKEN: "test-setup-token",
					BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
					APP_URL: "http://localhost:8787",
					TEST_MIGRATIONS: await readD1Migrations("./migrations"),
				},
			},
		}),
	],
}))
