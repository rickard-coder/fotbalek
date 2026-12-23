import { Hono } from "hono"
import { disconnectAll } from "../agents/connections"
import { requireAdmin } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { createInvite } from "../services/create-invite"
import { listAccounts } from "../services/list-accounts"
import { removeAccess } from "../services/remove-access"

export const admin = new Hono<{ Bindings: Env }>()
	.get("/users", requireAdmin, async (c) =>
		c.json(await listAccounts({ db: getDb(c.env) })),
	)
	.post("/users/:id/recovery-invite", requireAdmin, async (c) =>
		c.json(
			await createInvite({
				db: getDb(c.env),
				env: c.env,
				actor: c.var.user,
				recoveryFor: c.req.param("id"),
			}),
			201,
		),
	)
	.post("/users/:id/remove-access", requireAdmin, async (c) => {
		const userId = c.req.param("id")
		await removeAccess({ db: getDb(c.env), actor: c.var.user, userId })
		await disconnectAll({ env: c.env, userId })
		return c.json({ ok: true })
	})
