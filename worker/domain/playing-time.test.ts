import { expect, it } from "vitest"
import { playingTimeMs } from "./playing-time"

it("adds up closed segments and skips the gaps between them", () => {
	expect(
		playingTimeMs({
			segments: [
				{ startedAt: 0, endedAt: 60_000 },
				{ startedAt: 120_000, endedAt: 180_000 },
			],
			now: 200_000,
		}),
	).toBe(120_000)
})

it("counts an open segment up to now", () => {
	expect(
		playingTimeMs({ segments: [{ startedAt: 0, endedAt: null }], now: 5_000 }),
	).toBe(5_000)
})
