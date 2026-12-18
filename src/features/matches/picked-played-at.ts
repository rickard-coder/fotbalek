import { fromLocalInput } from "../../lib/local-datetime"

// A date the user never touched is left out, and the server logs the match at
// its own now; the phone's clock may run ahead of it.
export const pickedPlayedAt = (pickedAt: string | null) =>
	pickedAt === null ? {} : { playedAt: fromLocalInput(pickedAt) }
