import { Hono } from "hono"
import type { Env } from "./env"

const app = new Hono<{ Bindings: Env }>()

const routes = app.get("/api/health", (c) => c.json({ ok: true }))

export type AppType = typeof routes

export default { fetch: app.fetch } satisfies ExportedHandler<Env>
