import { Hono } from "hono"
import { previewInvite } from "../auth/preview-invite"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { createInvite } from "../services/create-invite"

export const invites = new Hono<{ Bindings: Env }>()
	.post("/", requireUser, async (c) =>
		c.json(
			await createInvite({
				db: getDb(c.env),
				env: c.env,
				createdBy: c.var.user.id,
			}),
			201,
		),
	)
	.get("/:token", async (c) =>
		c.json(
			await previewInvite({
				db: getDb(c.env),
				env: c.env,
				token: c.req.param("token"),
			}),
		),
	)
