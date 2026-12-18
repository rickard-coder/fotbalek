import { passkey } from "@better-auth/passkey"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { getDb } from "../db/get-db"
import * as schema from "../db/schema"
import type { Env } from "../env"
import { invitePlugin } from "./invite-plugin"

const SESSION_LIFETIME_S = 30 * 24 * 60 * 60

export const createAuth = (env: Env) => {
	const appUrl = new URL(env.APP_URL)
	return betterAuth({
		appName: "Fotbálek",
		baseURL: env.APP_URL,
		basePath: "/api/auth",
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(getDb(env), { provider: "sqlite", schema }),
		// Adding a passkey needs a fresh session, and without passwords nobody can refresh an old one.
		session: { expiresIn: SESSION_LIFETIME_S, freshAge: 0 },
		// The Worker limits requests itself (rate-limit.ts); better-auth's own limiter only lives in one isolate's memory.
		rateLimit: { enabled: false },
		advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
		plugins: [
			passkey({
				rpID: appUrl.hostname,
				rpName: "Fotbálek",
				origin: appUrl.origin,
				authenticatorSelection: { residentKey: "required" },
			}),
			invitePlugin({ env }),
		],
	})
}
