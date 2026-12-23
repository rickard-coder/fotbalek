import { createMiddleware } from "hono/factory"
import type { Env } from "./env"

type RateLimitParams = {
	binding: "AUTH_LIMITER" | "WRITE_LIMITER" | "REGISTER_LIMITER"
}

export const RATE_LIMITED = "Moc požadavků najednou, zkus to za chvíli."

const IPV6_GROUPS = 8

const groupsOf = (part: string) => (part === "" ? [] : part.split(":"))

// Who a request is counted against: an IPv4 address on its own, an IPv6 one by
// its /64 network, as one client usually holds a whole /64.
export const rateLimitKey = (address: string | undefined) => {
	if (address === undefined) return "unknown"
	if (!address.includes(":")) return address
	// An IPv4 address written as IPv6 (::ffff:203.0.113.7) is that IPv4 address.
	if (address.includes(".")) return address.slice(address.lastIndexOf(":") + 1)
	const [head = "", tail] = address.toLowerCase().split("::")
	const left = groupsOf(head)
	const right = tail === undefined ? [] : groupsOf(tail)
	const zeros = Array<string>(
		Math.max(IPV6_GROUPS - left.length - right.length, 0),
	).fill("0")
	const network = [...left, ...zeros, ...right]
		.slice(0, 4)
		.map((group) => group.replace(/^0+(?=.)/, ""))
	return `${network.join(":")}::/64`
}

// Counts requests per client address with a Workers Rate Limiting binding; without the binding it lets everything through.
export const rateLimit = ({ binding }: RateLimitParams) =>
	createMiddleware<{ Bindings: Env }>(async (c, next) => {
		const limiter = c.env[binding]
		if (limiter) {
			// Agents reach the Worker from their vendor's shared addresses, so they
			// are counted by whose agent it is.
			const key = c.env.AGENT_USER
				? `agent:${c.env.AGENT_USER.id}`
				: rateLimitKey(c.req.header("cf-connecting-ip"))
			const { success } = await limiter.limit({ key })
			if (!success) return c.json({ message: RATE_LIMITED }, 429)
		}
		await next()
	})
