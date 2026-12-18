import { env } from "cloudflare:workers"
import { beforeAll, describe, expect, it } from "vitest"
import {
	apiRequest,
	applyTestMigrations,
	inviteTokenOf,
	redeem,
	sessionCookieOf,
	signInAdmin,
	signInMember,
} from "../__support__/test-app"
import { createAuth, UNUSED_AUTH_PATHS } from "./create-auth"

type Endpoint = {
	path?: string
	options?: { metadata?: { SERVER_ONLY?: boolean } }
}

// What the app and the invite plugin call; see src/lib/auth-client.ts and its users.
const USED = [
	"/get-session",
	"/sign-out",
	"/revoke-other-sessions",
	"/passkey/generate-register-options",
	"/passkey/verify-registration",
	"/passkey/generate-authenticate-options",
	"/passkey/verify-authentication",
	"/passkey/list-user-passkeys",
	"/passkey/delete-passkey",
	"/invite/redeem",
]

let admin: { cookie: string; userId: string }

beforeAll(async () => {
	await applyTestMigrations()
	admin = await signInAdmin()
})

const meOf = async (cookie: string) => {
	const response = await apiRequest({ path: "/api/me", cookie })
	return response.json<{ user: { id: string } | null }>()
}

describe("better-auth endpoints", () => {
	it("answers 404 for the ones the app does not use", async () => {
		const updateUser = await apiRequest({
			path: "/api/auth/update-user",
			method: "POST",
			cookie: admin.cookie,
			body: { name: "x".repeat(10_000) },
		})
		const signUp = await apiRequest({
			path: "/api/auth/sign-up/email",
			method: "POST",
			body: { email: "a@b.cz", password: "password123", name: "A" },
		})

		expect(updateUser.status).toBe(404)
		expect(signUp.status).toBe(404)
	})

	it("disables everything it serves except what the app uses", () => {
		const routed = Object.values(
			createAuth(env).api as Record<string, Endpoint>,
		)
			.filter((endpoint) => !endpoint.options?.metadata?.SERVER_ONLY)
			.flatMap((endpoint) => (endpoint.path ? [endpoint.path] : []))

		const left = routed.filter(
			(path) => !USED.includes(path) && !UNUSED_AUTH_PATHS.includes(path),
		)

		// Paths with a parameter can't be listed; without social sign-in or passwords they do nothing.
		expect(left.toSorted()).toEqual(["/callback/:id", "/reset-password/:token"])
		expect(USED.filter((path) => UNUSED_AUTH_PATHS.includes(path))).toEqual([])
	})

	it("keeps the session and the passkey sign-in", async () => {
		const session = await apiRequest({
			path: "/api/auth/get-session",
			cookie: admin.cookie,
		})
		const challenge = await apiRequest({
			path: "/api/auth/passkey/generate-authenticate-options",
		})

		expect(session.status).toBe(200)
		expect(challenge.status).toBe(200)
	})
})

describe("passkeys", () => {
	it("require user verification to add one and to sign in", async () => {
		const register = await apiRequest({
			path: "/api/auth/passkey/generate-register-options",
			cookie: admin.cookie,
		})
		const authenticate = await apiRequest({
			path: "/api/auth/passkey/generate-authenticate-options",
		})

		expect(await register.json()).toMatchObject({
			authenticatorSelection: {
				residentKey: "required",
				userVerification: "required",
			},
		})
		expect(await authenticate.json()).toMatchObject({
			userVerification: "required",
		})
	})
})

describe("signing out other devices", () => {
	it("ends every other session of the account and keeps this one", async () => {
		const member = await signInMember({
			adminCookie: admin.cookie,
			name: "Dvě Zařízení",
		})
		const recovery = await apiRequest({
			path: `/api/admin/users/${member.userId}/recovery-invite`,
			method: "POST",
			cookie: admin.cookie,
		})
		const { url } = await recovery.json<{ url: string }>()
		const second = sessionCookieOf(await redeem({ token: inviteTokenOf(url) }))

		const response = await apiRequest({
			path: "/api/auth/revoke-other-sessions",
			method: "POST",
			cookie: second,
			body: {},
		})

		expect(response.status).toBe(200)
		expect(await meOf(member.cookie)).toEqual({ user: null })
		expect(await meOf(second)).toMatchObject({ user: { id: member.userId } })
		expect(await meOf(admin.cookie)).toMatchObject({
			user: { id: admin.userId },
		})
	})
})
