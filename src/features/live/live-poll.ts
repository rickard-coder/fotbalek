import { reopenOpen } from "../../../worker/domain/reopen-window"
import { LIVE_POLL_MS, PAUSED_POLL_MS } from "../../lib/polling"

type Polled = {
	status: "live" | "paused" | "finished"
	goalLog: unknown[]
	lastScoreAt: number | null
}

type LivePollMsParams = {
	match: Polled | undefined
	// Canceled or deleted, so there is nothing left to follow.
	gone: boolean
	now: number
}

// A match finished by live scoring keeps its last goal time as the finish.
export const reopenableSince = (match: Polled) =>
	match.status === "finished" && match.goalLog.length > 0
		? match.lastScoreAt
		: null

// A finished match is followed while its winning goal can be taken back, so
// every phone sees it once another one reopens it. A failed poll changes nothing.
export const livePollMs = ({ match, gone, now }: LivePollMsParams) => {
	if (match === undefined || gone) return false
	if (match.status === "live") return LIVE_POLL_MS
	if (match.status === "paused") return PAUSED_POLL_MS
	const finishedAt = reopenableSince(match)
	return finishedAt !== null && reopenOpen({ finishedAt, now })
		? LIVE_POLL_MS
		: false
}
