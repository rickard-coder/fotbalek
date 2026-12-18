import { describe, expect, it } from "vitest"
import headers from "../public/_headers?raw"

// The app's pages carry the headers in public/_headers; the API sets its own.
const headerOf = (name: string) =>
	headers
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line.toLowerCase().startsWith(`${name.toLowerCase()}:`))
		?.slice(name.length + 1)
		.trim()

describe("the app's page headers", () => {
	it("send no referrer, so the address of a page is never passed on", () => {
		expect(headerOf("Referrer-Policy")).toBe("no-referrer")
	})
})
