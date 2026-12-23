import { describe, expect, it } from "vitest"
import { REOPEN_MS } from "../../../worker/domain/reopen-window"
import { LIVE_POLL_MS, PAUSED_POLL_MS } from "../../lib/polling"
import { livePollMs, reopenableSince } from "./live-poll"

const NOW = Date.UTC(2026, 11, 18, 18)

const finished = (lastScoreAt: number) => ({
	status: "finished" as const,
	goalLog: ["blue" as const],
	lastScoreAt,
})

describe("livePollMs", () => {
	it("follows a match in play often and a paused one now and then", () => {
		const live = { status: "live" as const, goalLog: [], lastScoreAt: null }

		expect(livePollMs({ match: live, gone: false, now: NOW })).toBe(
			LIVE_POLL_MS,
		)
		expect(
			livePollMs({
				match: { ...live, status: "paused" },
				gone: false,
				now: NOW,
			}),
		).toBe(PAUSED_POLL_MS)
	})

	it("keeps following a finished match while its winning goal can be taken back", () => {
		expect(
			livePollMs({ match: finished(NOW - 60_000), gone: false, now: NOW }),
		).toBe(LIVE_POLL_MS)
		expect(
			livePollMs({ match: finished(NOW - REOPEN_MS), gone: false, now: NOW }),
		).toBe(false)
	})

	it("stops for a match that is gone, whatever was last seen of it", () => {
		const live = { status: "live" as const, goalLog: [], lastScoreAt: null }

		expect(livePollMs({ match: live, gone: true, now: NOW })).toBe(false)
	})

	it("stops for a finished match no goal was scored in live, and before the first answer", () => {
		expect(
			livePollMs({
				match: { ...finished(NOW), goalLog: [] },
				gone: false,
				now: NOW,
			}),
		).toBe(false)
		expect(livePollMs({ match: undefined, gone: false, now: NOW })).toBe(false)
	})
})

describe("reopenableSince", () => {
	it("gives the finish of a match finished by live scoring, and nothing otherwise", () => {
		expect(reopenableSince(finished(NOW))).toBe(NOW)
		expect(reopenableSince({ ...finished(NOW), goalLog: [] })).toBeNull()
		expect(reopenableSince({ ...finished(NOW), status: "live" })).toBeNull()
	})
})
