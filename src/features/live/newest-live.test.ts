import { describe, expect, it } from "vitest"
import { newestLive } from "./newest-live"

const score = (version: number, scoreBlue: number) => ({ version, scoreBlue })

describe("newestLive", () => {
	it("keeps the cached score when a slower poll brings an older version", () => {
		expect(newestLive({ cached: score(7, 5), incoming: score(6, 4) })).toEqual(
			score(7, 5),
		)
	})

	it("takes a newer version", () => {
		expect(newestLive({ cached: score(6, 4), incoming: score(7, 5) })).toEqual(
			score(7, 5),
		)
	})

	it("takes the server's answer for the same version or an empty cache", () => {
		expect(newestLive({ cached: score(7, 5), incoming: score(7, 6) })).toEqual(
			score(7, 6),
		)
		expect(newestLive({ cached: undefined, incoming: score(1, 0) })).toEqual(
			score(1, 0),
		)
	})
})
