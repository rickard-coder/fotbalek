import { Hono } from "hono"
import { getDb } from "../db/get-db"
import type { Env } from "../env"
import { getHome } from "../services/get-home"
import { getPlayerProfile } from "../services/get-player-profile"
import { listEloHistory } from "../services/list-elo-history"
import { leagueInput, listLeaderboard } from "../services/list-leaderboard"
import {
	listMonthLeaderboard,
	monthInput,
} from "../services/list-month-leaderboard"
import { listPositionElo } from "../services/list-position-elo"
import { validated } from "../validated"

export const readModels = new Hono<{ Bindings: Env }>()
	.get(
		"/home",
		validated({ target: "query", schema: leagueInput }),
		async (c) =>
			c.json(await getHome({ db: getDb(c.env), ...c.req.valid("query") })),
	)
	.get(
		"/leaderboard",
		validated({ target: "query", schema: leagueInput }),
		async (c) =>
			c.json(
				await listLeaderboard({ db: getDb(c.env), ...c.req.valid("query") }),
			),
	)
	.get(
		"/leaderboard/month",
		validated({ target: "query", schema: monthInput }),
		async (c) =>
			c.json(
				await listMonthLeaderboard({
					db: getDb(c.env),
					...c.req.valid("query"),
				}),
			),
	)
	.get(
		"/elo-history",
		validated({ target: "query", schema: leagueInput }),
		async (c) =>
			c.json(
				await listEloHistory({ db: getDb(c.env), ...c.req.valid("query") }),
			),
	)
	.get("/elo-positions", async (c) =>
		c.json(await listPositionElo({ db: getDb(c.env) })),
	)
	.get(
		"/players/:id/profile",
		validated({ target: "query", schema: leagueInput }),
		async (c) =>
			c.json(
				await getPlayerProfile({
					db: getDb(c.env),
					id: c.req.param("id"),
					...c.req.valid("query"),
				}),
			),
	)
