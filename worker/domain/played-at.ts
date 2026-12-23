import { Refusal } from "../refusal"
import { LOCK_MS } from "./permissions"

// When a logged match may say it was played, and how long it may have taken.

export const EARLIEST_PLAYED_AT = Date.UTC(2020, 0, 1)
// A phone whose clock runs a little ahead can still log a match "now".
export const FUTURE_SLACK_MS = 5 * 60 * 1000
export const MAX_DURATION_MINUTES = 180

export const DATE_TOO_OLD = "The date has to be within the last 7 days."
export const DATE_IN_FUTURE = "The date can't be in the future."
export const DATE_INVALID = "That date isn't valid."
export const DURATION_TOO_LONG = `A match can take at most ${MAX_DURATION_MINUTES} minutes.`

type CheckPlayedAtParams = { playedAt: number; now: number; admin: boolean }

// A member may not date a match where the 7-day lock already keeps them out of it.
export const checkPlayedAt = ({
	playedAt,
	now,
	admin,
}: CheckPlayedAtParams): void => {
	if (playedAt < EARLIEST_PLAYED_AT) throw new Refusal(400, DATE_INVALID)
	if (playedAt > now + FUTURE_SLACK_MS) throw new Refusal(400, DATE_IN_FUTURE)
	if (!admin && now - playedAt > LOCK_MS) throw new Refusal(400, DATE_TOO_OLD)
}

export const checkDuration = (minutes: number | null | undefined): void => {
	if (minutes != null && minutes > MAX_DURATION_MINUTES) {
		throw new Refusal(400, DURATION_TOO_LONG)
	}
}
