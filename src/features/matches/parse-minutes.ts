import { MAX_DURATION_MINUTES } from "../../../worker/domain/played-at"

export const MINUTES_HINT = `Whole minutes from 1 to ${MAX_DURATION_MINUTES}, or leave it empty.`

// The length as typed: empty means none. Anything else that isn't a length the
// server takes is an error, never quietly dropped.
export const parseMinutes = (typed: string) => {
	const text = typed.trim()
	if (text === "") return { ok: true, minutes: null } as const
	const minutes = Number(text)
	return /^\d+$/.test(text) && minutes >= 1 && minutes <= MAX_DURATION_MINUTES
		? ({ ok: true, minutes } as const)
		: ({ ok: false, minutes: null } as const)
}
