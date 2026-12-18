import { createMiddleware } from "hono/factory"
import type { Env } from "./env"

type RateLimitParams = { binding: "AUTH_LIMITER" | "WRITE_LIMITER" }

export const RATE_LIMITED = "Moc požadavků najednou, zkus to za chvíli."

// Counts requests per client address with a Workers Rate Limiting binding; without the binding it lets everything through.
export const rateLimit = ({ binding }: RateLimitParams) =>
	createMiddleware<{ Bindings: Env }>(async (c, next) => {
		const limiter = c.env[binding]
		if (limiter) {
			const key = c.req.header("cf-connecting-ip") ?? "unknown"
			const { success } = await limiter.limit({ key })
			if (!success) return c.json({ message: RATE_LIMITED }, 429)
		}
		await next()
	})
