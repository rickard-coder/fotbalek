import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import type { Env } from "./env"
import { rateLimit, rateLimitKey } from "./rate-limit"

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

describe("rateLimitKey", () => {
	it("keys an IPv4 address on the whole address", () => {
		expect(rateLimitKey("203.0.113.7")).toBe("203.0.113.7")
		expect(rateLimitKey("::ffff:203.0.113.7")).toBe("203.0.113.7")
	})

	it("keys an IPv6 address on its /64 network, however it is written", () => {
		const key = "2001:db8:85a3:1::/64"

		expect(rateLimitKey("2001:db8:85a3:1:2:3:4:5")).toBe(key)
		expect(rateLimitKey("2001:0DB8:85a3:0001::9")).toBe(key)
		expect(rateLimitKey("2001:db8:85a3:1:ffff::")).toBe(key)
		expect(rateLimitKey("2001:db8::1")).toBe("2001:db8:0:0::/64")
		expect(rateLimitKey("::1")).toBe("0:0:0:0::/64")
	})

	it("keys a request without an address together", () => {
		expect(rateLimitKey(undefined)).toBe("unknown")
	})

	it("counts two addresses of one IPv6 network together", async () => {
		const limiter = fakeLimiter(true)

		await post(
			{ WRITE_LIMITER: limiter },
			{ "cf-connecting-ip": "2001:db8:85a3:1::a" },
		)
		await post(
			{ WRITE_LIMITER: limiter },
			{ "cf-connecting-ip": "2001:db8:85a3:1::b" },
		)

		expect(limiter.keys).toEqual([
			"2001:db8:85a3:1::/64",
			"2001:db8:85a3:1::/64",
		])
	})
})
