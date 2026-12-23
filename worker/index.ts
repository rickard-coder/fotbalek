import { Hono } from "hono"
import { csrf } from "hono/csrf"
import { HTTPException } from "hono/http-exception"
import { secureHeaders } from "hono/secure-headers"
import { MCP_PATH, oauthProvider } from "./agents/oauth"
import { createAuth } from "./auth/create-auth"
import { type Db, getDb } from "./db/get-db"
import type { Env } from "./env"
import { purgeDeleted } from "./jobs/purge-deleted"
import { settleLive } from "./jobs/settle-live"
import { rateLimit } from "./rate-limit"
import { Refusal } from "./refusal"
import { admin } from "./routes/admin"
import { agents } from "./routes/agents"
import { history } from "./routes/history"
import { invites } from "./routes/invites"
import { live } from "./routes/live"
import { matches } from "./routes/matches"
import { me } from "./routes/me"
import { players } from "./routes/players"
import { readModels } from "./routes/read-models"
import { table } from "./routes/table"
import { tournaments } from "./routes/tournaments"
import { serveAsset } from "./serve-asset"

type CronJobParams = { db: Db; now: number }

const CRON_JOBS: Partial<
	Record<string, (params: CronJobParams) => Promise<number>>
> = { "*/5 * * * *": settleLive, "0 3 * * *": purgeDeleted }

const app = new Hono<{ Bindings: Env }>()

app.onError((error, c) => {
	if (error instanceof Refusal) {
		return c.json({ message: error.message }, error.status)
	}
	if (error instanceof HTTPException && error.status === 403) {
		return c.json({ message: "This request didn't come from Fotbálek." }, 403)
	}
	if (error instanceof HTTPException) return error.getResponse()
	console.error(error)
	return c.json({ message: "Something went wrong." }, 500)
})

// The SPA's own headers live in public/_headers.
app.use("/api/*", secureHeaders())
app.use("/api/auth/*", rateLimit({ binding: "AUTH_LIMITER" }))
app.use("/api/invites/*", rateLimit({ binding: "AUTH_LIMITER" }))
app.on(
	["POST", "PUT", "PATCH", "DELETE"],
	"/api/*",
	rateLimit({ binding: "WRITE_LIMITER" }),
)
app.use(
	"/api/*",
	csrf({ origin: (origin, c) => origin === new URL(c.env.APP_URL).origin }),
)

// Agents: the MCP endpoint and the OAuth sign-in that guards it. These stand
// outside /api because agents call them from other origins, with their own tokens.
app.use("/oauth/*", rateLimit({ binding: "AUTH_LIMITER" }))
// Registering needs no sign-in and leaves a record behind.
app.use("/oauth/register", rateLimit({ binding: "REGISTER_LIMITER" }))
for (const path of [MCP_PATH, "/oauth/*", "/.well-known/*"]) {
	app.all(path, (c) =>
		oauthProvider({ env: c.env, fetchApi: app.fetch }).fetch(
			c.req.raw,
			c.env,
			c.executionCtx as ExecutionContext,
		),
	)
}

app.get("/assets/*", (c) =>
	serveAsset({ assets: c.env.ASSETS, request: c.req.raw }),
)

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
	.route("/api/table", table)
	.route("/api/tournaments", tournaments)
	.route("/api/history", history)
	.route("/api/agents", agents)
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
