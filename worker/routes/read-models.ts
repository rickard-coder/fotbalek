import { Hono } from "hono"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { getHome } from "../services/get-home"
import { getPlayerProfile } from "../services/get-player-profile"
import { listEloHistory } from "../services/list-elo-history"
import { listLeaderboard } from "../services/list-leaderboard"
import { listPositionElo } from "../services/list-position-elo"

export const readModels = new Hono<{ Bindings: Env }>()
	.get("/home", async (c) => c.json(await getHome({ db: getDb(c.env) })))
	.get("/leaderboard", async (c) =>
		c.json(await listLeaderboard({ db: getDb(c.env) })),
	)
	.get("/elo-history", async (c) =>
		c.json(await listEloHistory({ db: getDb(c.env) })),
	)
	.get("/elo-positions", async (c) =>
		c.json(await listPositionElo({ db: getDb(c.env) })),
	)
	.get("/players/:id/profile", async (c) =>
		c.json(await getPlayerProfile({ db: getDb(c.env), id: c.req.param("id") })),
	)
