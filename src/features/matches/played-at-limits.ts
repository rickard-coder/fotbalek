import { LOCK_MS } from "../../../worker/domain/permissions"
import { EARLIEST_PLAYED_AT } from "../../../worker/domain/played-at"
import { toLocalInput } from "../../lib/local-datetime"

const MINUTE_MS = 60_000

type PlayedAtLimitsParams = { now: number; admin: boolean }

// The range "Kdy se hrálo" offers: up to the current minute, and back to 2020
// for the admin or 7 days for a member. A member's earliest minute is rounded
// up, so picking it still passes the server's check.
export const playedAtLimits = ({ now, admin }: PlayedAtLimitsParams) => ({
	min: toLocalInput(admin ? EARLIEST_PLAYED_AT : now - LOCK_MS + MINUTE_MS),
	max: toLocalInput(now),
})
