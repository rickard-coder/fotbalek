import { Hono } from "hono"
import { getSessionUser, requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { undoChange } from "../history/undo-change"
import { listHistory, listHistoryInput } from "../services/list-history"
import { validated } from "../validated"

export const history = new Hono<{ Bindings: Env }>()
	.get(
		"/",
		validated({ target: "query", schema: listHistoryInput }),
		async (c) =>
			c.json(
				await listHistory({
					db: getDb(c.env),
					viewer: await getSessionUser({
						env: c.env,
						headers: c.req.raw.headers,
					}),
					...c.req.valid("query"),
				}),
			),
	)
	.post("/:id/undo", requireUser, async (c) => {
		const { id, at, actorName, summary, action } = await undoChange({
			db: getDb(c.env),
			changeId: c.req.param("id"),
			actor: c.var.user,
		})
		return c.json({ id, at, actorName, summary, action })
	})
