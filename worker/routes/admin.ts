import { Hono } from "hono"
import { requireAdmin } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { createInvite } from "../services/create-invite"
import { removeAccess } from "../services/remove-access"

export const admin = new Hono<{ Bindings: Env }>()
	.post("/users/:id/recovery-invite", requireAdmin, async (c) =>
		c.json(
			await createInvite({
				db: getDb(c.env),
				env: c.env,
				createdBy: c.var.user.id,
				recoveryFor: c.req.param("id"),
			}),
			201,
		),
	)
	.post("/users/:id/remove-access", requireAdmin, async (c) => {
		await removeAccess({
			db: getDb(c.env),
			actor: c.var.user,
			userId: c.req.param("id"),
		})
		return c.json({ ok: true })
	})
