import { createExecutionContext } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { expect, it } from "vitest"
import worker from "./index"

const getAsset = (stored: Response) =>
	worker.fetch(
		new Request(new URL("/assets/index-abc123.js", env.APP_URL)),
		{ ...env, ASSETS: { fetch: async () => stored } as unknown as Fetcher },
		createExecutionContext(),
	)

it("lets the browser keep an app file for a year without asking again", async () => {
	const response = await getAsset(
		new Response("let a", {
			headers: {
				"content-type": "text/javascript",
				"cache-control": "public, max-age=0, must-revalidate",
				etag: '"abc"',
			},
		}),
	)

	expect(response.status).toBe(200)
	expect(await response.text()).toBe("let a")
	expect(response.headers.get("cache-control")).toBe(
		"public, max-age=31536000, immutable",
	)
	expect(response.headers.get("etag")).toBe('"abc"')
})

it("answers 404 for a missing app file, never the page kept under its name", async () => {
	const response = await getAsset(
		new Response("<!doctype html>", {
			headers: { "content-type": "text/html; charset=utf-8" },
		}),
	)

	expect(response.status).toBe(404)
	expect(response.headers.get("cache-control")).toBe("no-store")
	expect(await response.text()).toBe("")
})

it("passes on that a file the browser has did not change", async () => {
	const response = await getAsset(new Response(null, { status: 304 }))

	expect(response.status).toBe(304)
})
