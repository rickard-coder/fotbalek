import { env, exports } from "cloudflare:workers"
import { describe, expect, it } from "vitest"

const FOREIGN = "https://someone-else.workers.dev"

const post = (path: string, headers: Record<string, string>) =>
	exports.default.fetch(new URL(path, env.APP_URL), {
		method: "POST",
		headers,
	})

it("answers the health check", async () => {
	const response = await exports.default.fetch("http://localhost/api/health")

	expect(response.status).toBe(200)
	expect(await response.json()).toEqual({ ok: true })
})

describe("origin check", () => {
	it("refuses a body-less write sent from another site", async () => {
		const response = await post("/api/history/any/undo", { origin: FOREIGN })

		expect(response.status).toBe(403)
		expect(await response.json()).toEqual({
			message: "Tenhle požadavek nepřišel z Fotbálku.",
		})
	})

	it("refuses an invite redeem form sent from another site", async () => {
		const response = await post("/api/auth/invite/redeem", {
			origin: FOREIGN,
			"content-type": "application/x-www-form-urlencoded",
		})

		expect(response.status).toBe(403)
	})

	it("lets a write from the app's own origin through to its checks", async () => {
		const response = await post("/api/history/any/undo", {
			origin: new URL(env.APP_URL).origin,
		})

		expect(response.status).toBe(401)
	})
})
