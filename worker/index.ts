import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { createAuth } from "./auth/create-auth"
import { type Db, getDb } from "./db/get-db"
import type { Env } from "./env"
import { autoPause } from "./jobs/auto-pause"
import { purgeDeleted } from "./jobs/purge-deleted"
import { Refusal } from "./refusal"
import { admin } from "./routes/admin"
import { history } from "./routes/history"
import { invites } from "./routes/invites"
import { live } from "./routes/live"
import { matches } from "./routes/matches"
import { me } from "./routes/me"
import { players } from "./routes/players"
import { readModels } from "./routes/read-models"
import { tournaments } from "./routes/tournaments"

type CronJobParams = { db: Db; now: number }

const CRON_JOBS: Partial<
	Record<string, (params: CronJobParams) => Promise<number>>
> = { "*/5 * * * *": autoPause, "0 3 * * *": purgeDeleted }

const app = new Hono<{ Bindings: Env }>()

app.onError((error, c) => {
	if (error instanceof Refusal) {
		return c.json({ message: error.message }, error.status)
	}
	if (error instanceof HTTPException) return error.getResponse()
	console.error(error)
	return c.json({ message: "Něco se pokazilo." }, 500)
})

const routes = app
	.on(["GET", "POST"], "/api/auth/*", (c) =>
		createAuth(c.env).handler(c.req.raw),
	)
	.get("/api/health", (c) => c.json({ ok: true }))
	.route("/api/me", me)
	.route("/api/invites", invites)
	.route("/api/admin", admin)
	.route("/api/players", players)
	.route("/api/matches", matches)
	.route("/api/live", live)
	.route("/api/tournaments", tournaments)
	.route("/api/history", history)
	.route("/api", readModels)

export type AppType = typeof routes

export default {
	fetch: app.fetch,
	scheduled: async (controller, env) => {
		await CRON_JOBS[controller.cron]?.({
			db: getDb(env),
			now: controller.scheduledTime,
		})
	},
} satisfies ExportedHandler<Env>
