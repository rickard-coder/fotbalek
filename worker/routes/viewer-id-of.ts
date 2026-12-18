import type { Context } from "hono"
import { getSessionUser } from "../auth/require-user"
import type { Env } from "../env"

// The signed-in user's id on a public read, or null; lets a payload say "mine"
// without showing whose it is.
export const viewerIdOf = async (c: Context<{ Bindings: Env }>) =>
	(await getSessionUser({ env: c.env, headers: c.req.raw.headers }))?.id ?? null
