import { Hono } from "hono"
import { getSessionUser } from "../auth/require-user"
import type { Env } from "../env"

export const me = new Hono<{ Bindings: Env }>().get("/", async (c) =>
	c.json({
		user: await getSessionUser({ env: c.env, headers: c.req.raw.headers }),
	}),
)
