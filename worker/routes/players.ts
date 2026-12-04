import { Hono } from "hono"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { createPlayer, createPlayerInput } from "../services/create-player"
import { deletePlayer } from "../services/delete-player"
import { listPlayers } from "../services/list-players"
import { mergePlayers, mergePlayersInput } from "../services/merge-players"
import { renamePlayer, renamePlayerInput } from "../services/rename-player"
import { validated } from "../validated"

export const players = new Hono<{ Bindings: Env }>()
	.get("/", async (c) => c.json(await listPlayers({ db: getDb(c.env) })))
	.post(
		"/",
		requireUser,
		validated({ target: "json", schema: createPlayerInput }),
		async (c) =>
			c.json(
				await createPlayer({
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
		validated({ target: "json", schema: renamePlayerInput }),
		async (c) =>
			c.json(
				await renamePlayer({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.post(
		"/:id/merge",
		requireUser,
		validated({ target: "json", schema: mergePlayersInput }),
		async (c) =>
			c.json(
				await mergePlayers({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.delete("/:id", requireUser, async (c) =>
		c.json(
			await deletePlayer({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
