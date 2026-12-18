import { Hono } from "hono"
import { requireUser } from "../auth/require-user"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { addEntrant, addEntrantInput } from "../services/add-entrant"
import {
	createTournament,
	createTournamentInput,
} from "../services/create-tournament"
import { deleteTournament } from "../services/delete-tournament"
import { getTournament } from "../services/get-tournament"
import { listTournaments } from "../services/list-tournaments"
import { removeEntrant } from "../services/remove-entrant"
import {
	setBracketOrder,
	setBracketOrderInput,
} from "../services/set-bracket-order"
import {
	updateTournament,
	updateTournamentInput,
} from "../services/update-tournament"
import { validated } from "../validated"
import { viewerIdOf } from "./viewer-id-of"

export const tournaments = new Hono<{ Bindings: Env }>()
	.get("/", async (c) => c.json(await listTournaments({ db: getDb(c.env) })))
	.get("/:id", async (c) =>
		c.json(
			await getTournament({
				db: getDb(c.env),
				id: c.req.param("id"),
				viewerId: await viewerIdOf(c),
			}),
		),
	)
	.post(
		"/",
		requireUser,
		validated({ target: "json", schema: createTournamentInput }),
		async (c) =>
			c.json(
				await createTournament({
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
		validated({ target: "json", schema: updateTournamentInput }),
		async (c) =>
			c.json(
				await updateTournament({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
	.delete("/:id", requireUser, async (c) =>
		c.json(
			await deleteTournament({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
			}),
		),
	)
	.post(
		"/:id/entrants",
		requireUser,
		validated({ target: "json", schema: addEntrantInput }),
		async (c) =>
			c.json(
				await addEntrant({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
				201,
			),
	)
	.delete("/:id/entrants/:entrantId", requireUser, async (c) =>
		c.json(
			await removeEntrant({
				db: getDb(c.env),
				actor: c.var.user,
				id: c.req.param("id"),
				entrantId: c.req.param("entrantId"),
			}),
		),
	)
	.put(
		"/:id/bracket-order",
		requireUser,
		validated({ target: "json", schema: setBracketOrderInput }),
		async (c) =>
			c.json(
				await setBracketOrder({
					db: getDb(c.env),
					actor: c.var.user,
					id: c.req.param("id"),
					...c.req.valid("json"),
				}),
			),
	)
