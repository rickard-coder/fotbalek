import { passkey } from "@better-auth/passkey"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { getDb } from "../db/get-db"
import * as schema from "../db/schema"
import type { Env } from "../env"
import { invitePlugin } from "./invite-plugin"

const SESSION_LIFETIME_S = 30 * 24 * 60 * 60

// better-auth serves these, but Fotbálek signs in with passkeys only: no
// passwords, e-mail or social accounts. The app uses get-session, sign-out,
// revoke-other-sessions, the passkey endpoints below and the invite plugin.
export const UNUSED_AUTH_PATHS = [
	"/sign-in/social",
	"/sign-in/email",
	"/sign-up/email",
	"/request-password-reset",
	"/reset-password",
	"/verify-password",
	"/verify-email",
	"/send-verification-email",
	"/change-email",
	"/change-password",
	"/update-user",
	"/update-session",
	"/delete-user",
	"/delete-user/callback",
	"/list-sessions",
	"/revoke-session",
	"/revoke-sessions",
	"/link-social",
	"/list-accounts",
	"/unlink-account",
	"/refresh-token",
	"/get-access-token",
	"/account-info",
	"/passkey/update-passkey",
	"/ok",
	"/error",
]

export const createAuth = (env: Env) => {
	const appUrl = new URL(env.APP_URL)
	return betterAuth({
		appName: "Fotbálek",
		baseURL: env.APP_URL,
		basePath: "/api/auth",
		disabledPaths: UNUSED_AUTH_PATHS,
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
				// A passkey must prove it's its owner (PIN, fingerprint), not just be present.
				authenticatorSelection: {
					residentKey: "required",
					userVerification: "required",
				},
			}),
			invitePlugin({ env }),
		],
	})
}
