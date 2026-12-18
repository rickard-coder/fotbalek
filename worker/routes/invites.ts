import { Hono } from "hono"
import { previewInvite, previewInviteInput } from "../auth/preview-invite"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { createInvite } from "../services/create-invite"
import { listInvites } from "../services/list-invites"
import { revokeInvite } from "../services/revoke-invite"
import { validated } from "../validated"

export const invites = new Hono<{ Bindings: Env }>()
	.get("/", requireUser, async (c) =>
		c.json(await listInvites({ db: getDb(c.env), viewer: c.var.user })),
	)
	.post("/", requireUser, async (c) =>
		c.json(
			await createInvite({
				db: getDb(c.env),
				env: c.env,
				actor: c.var.user,
			}),
			201,
		),
	)
	// The token travels in the body, so it stays out of URLs and request logs.
	.post(
		"/preview",
		validated({ target: "json", schema: previewInviteInput }),
		async (c) =>
			c.json(
				await previewInvite({
					db: getDb(c.env),
					env: c.env,
					...c.req.valid("json"),
				}),
			),
	)
	.delete("/:id", requireUser, async (c) => {
		await revokeInvite({
			db: getDb(c.env),
			actor: c.var.user,
			id: c.req.param("id"),
		})
		return c.json({ ok: true })
	})
