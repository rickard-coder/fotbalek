import { Hono } from "hono"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { deleteMatch } from "../services/delete-match"
import { editMatch, editMatchInput } from "../services/edit-match"
import {
	getMatch,
	listMatches,
	listMatchesInput,
} from "../services/list-matches"
import { recordMatch, recordMatchInput } from "../services/record-match"
import { validated } from "../validated"
import { viewerIdOf } from "./viewer-id-of"

export const matches = new Hono<{ Bindings: Env }>()
	.get(
		"/",
		validated({ target: "query", schema: listMatchesInput }),
		async (c) =>
			c.json(
				await listMatches({
					db: getDb(c.env),
					viewerId: await viewerIdOf(c),
					...c.req.valid("query"),
				}),
			),
	)
	.get("/:id", async (c) =>
		c.json(
			await getMatch({
				db: getDb(c.env),
				id: c.req.param("id"),
				viewerId: await viewerIdOf(c),
			}),
		),
	)
	.post(
		"/",
		requireUser,
		validated({ target: "json", schema: recordMatchInput }),
		async (c) =>
			c.json(
				await recordMatch({
					db: getDb(c.env),
					actor: c.var.user,
					...c.req.valid("json"),
				}),
				201,
			),
	)
	.patch(
		"/:id",
		requireUser,
		validated({ target: "json", schema: editMatchInput }),
		async (c) =>
			c.json(
				await editMatch({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.delete("/:id", requireUser, async (c) =>
		c.json(
			await deleteMatch({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
