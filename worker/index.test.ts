import { createExecutionContext } from "cloudflare:test"
import { env, exports } from "cloudflare:workers"
import { describe, expect, it } from "vitest"
import worker from "./index"

const FOREIGN = "https://someone-else.workers.dev"

const post = (path: string, headers: Record<string, string>) =>
	exports.default.fetch(new URL(path, env.APP_URL), {
		method: "POST",
		headers,
	})

it("answers the health check", async () => {
	const response = await exports.default.fetch("http://localhost/api/health")

	expect(response.status).toBe(200)
	expect(await response.json()).toEqual({ ok: true })
})

it("sends security headers with API answers, refusals and sign-in included", async () => {
	const responses = [
		await exports.default.fetch(new URL("/api/health", env.APP_URL)),
		await exports.default.fetch(new URL("/api/me", env.APP_URL)),
		await exports.default.fetch(new URL("/api/live/missing", env.APP_URL)),
		await exports.default.fetch(new URL("/api/auth/get-session", env.APP_URL)),
	]

	for (const response of responses) {
		expect(response.headers.get("x-content-type-options")).toBe("nosniff")
		expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN")
		expect(response.headers.get("strict-transport-security")).toContain(
			"max-age=",
		)
	}
})

describe("origin check", () => {
	it("refuses a body-less write sent from another site", async () => {
		const response = await post("/api/history/any/undo", { origin: FOREIGN })

		expect(response.status).toBe(403)
		expect(await response.json()).toEqual({
			message: "This request didn't come from Fotbálek.",
		})
	})

	it("refuses an invite redeem form sent from another site", async () => {
		const response = await post("/api/auth/invite/redeem", {
			origin: FOREIGN,
			"content-type": "application/x-www-form-urlencoded",
		})

		expect(response.status).toBe(403)
	})

	it("lets a write from the app's own origin through to its checks", async () => {
		const response = await post("/api/history/any/undo", {
			origin: new URL(env.APP_URL).origin,
		})

		expect(response.status).toBe(401)
	})
})

describe("rate limits", () => {
	const refusing = { limit: async () => ({ success: false }) }
	const allowing = { limit: async () => ({ success: true }) }

	const send = (
		path: string,
		method: string,
		limiters: { AUTH_LIMITER?: RateLimit; WRITE_LIMITER?: RateLimit },
	) =>
		worker.fetch(
			new Request(new URL(path, env.APP_URL), {
				method,
				headers: { origin: new URL(env.APP_URL).origin },
			}),
			{ ...env, ...limiters },
			createExecutionContext(),
		)

	it("limits sign-in and invite requests, reads included", async () => {
		const limited = { AUTH_LIMITER: refusing, WRITE_LIMITER: allowing }

		const responses = [
			await send("/api/auth/get-session", "GET", limited),
			await send(
				"/api/auth/passkey/generate-authenticate-options",
				"GET",
				limited,
			),
			await send("/api/invites", "POST", limited),
		]

		for (const response of responses) {
			expect(response.status).toBe(429)
			expect(await response.json()).toEqual({
				message: "Too many requests. Try again in a moment.",
			})
		}
	})

	it("come from the Worker's configuration", async () => {
		expect(await env.AUTH_LIMITER?.limit({ key: "test" })).toEqual({
			success: true,
		})
		expect(await env.WRITE_LIMITER?.limit({ key: "test" })).toEqual({
			success: true,
		})
	})

	it("limits writes but not reads elsewhere", async () => {
		const limited = { AUTH_LIMITER: allowing, WRITE_LIMITER: refusing }

		const write = await send("/api/players", "POST", limited)
		const read = await send("/api/health", "GET", limited)

		expect(write.status).toBe(429)
		expect(read.status).toBe(200)
	})
})
