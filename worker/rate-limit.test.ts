import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import type { Env } from "./env"
import { rateLimit } from "./rate-limit"

const fakeLimiter = (success: boolean) => {
	const keys: string[] = []
	return {
		keys,
		limit: async ({ key }: RateLimitOptions) => {
			keys.push(key)
			return { success }
		},
	}
}

const app = new Hono<{ Bindings: Env }>()
	.use("/api/*", rateLimit({ binding: "WRITE_LIMITER" }))
	.post("/api/thing", (c) => c.json({ ok: true }))

const post = (env: Partial<Env>, headers: Record<string, string> = {}) =>
	app.request("/api/thing", { method: "POST", headers }, env)

describe("rateLimit", () => {
	it("answers 429 once the limiter says no, keyed on the client address", async () => {
		const limiter = fakeLimiter(false)

		const response = await post(
			{ WRITE_LIMITER: limiter },
			{ "cf-connecting-ip": "203.0.113.7" },
		)

		expect(response.status).toBe(429)
		expect(await response.json()).toEqual({
			message: "Moc požadavků najednou, zkus to za chvíli.",
		})
		expect(limiter.keys).toEqual(["203.0.113.7"])
	})

	it("lets the request through while the limiter allows it", async () => {
		const limiter = fakeLimiter(true)

		const response = await post({ WRITE_LIMITER: limiter })

		expect(response.status).toBe(200)
		expect(limiter.keys).toEqual(["unknown"])
	})

	it("does nothing without the binding", async () => {
		const response = await post({})

		expect(response.status).toBe(200)
	})
})
