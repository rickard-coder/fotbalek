import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { createAuth } from "./auth/create-auth"
import type { Env } from "./env"
import { Refusal } from "./refusal"
import { admin } from "./routes/admin"
import { invites } from "./routes/invites"
import { matches } from "./routes/matches"
import { me } from "./routes/me"
import { players } from "./routes/players"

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

export type AppType = typeof routes

export default { fetch: app.fetch } satisfies ExportedHandler<Env>
