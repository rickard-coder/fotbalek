import { Hono } from "hono"
import { getSessionUser, requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { deletePasskey } from "../services/delete-passkey"
import { listPasskeys } from "../services/list-passkeys"
import { signOutDevices } from "../services/sign-out-devices"

// The app itself manages passkeys and sessions through better-auth, which needs
// the browser's session cookie. The routes below /me are for agents, which have none.
export const me = new Hono<{ Bindings: Env }>()
	.get("/", async (c) =>
		c.json({
			user: await getSessionUser({ env: c.env, headers: c.req.raw.headers }),
		}),
	)
	.get("/passkeys", requireUser, async (c) =>
		c.json(await listPasskeys({ db: getDb(c.env), userId: c.var.user.id })),
	)
	.delete("/passkeys/:id", requireUser, async (c) => {
		await deletePasskey({
			db: getDb(c.env),
			userId: c.var.user.id,
			id: c.req.param("id"),
		})
		return c.json({ ok: true })
	})
	.post("/sign-out-devices", requireUser, async (c) =>
		c.json(await signOutDevices({ db: getDb(c.env), userId: c.var.user.id })),
	)
