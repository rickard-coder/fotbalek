import type { RoleSwap } from "../domain/positions"

type Edited = {
	scoreBlue: number
	scoreOrange: number
	playedAt: number
	durationMs: number | null
	tournamentId: string | null
	roleSwaps: RoleSwap[]
	// Player ids by side, a pair as [Defense, Attack].
	blue: string[]
	orange: string[]
}
type DescribeEditParams = { before: Edited; after: Edited }

const moment = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "numeric",
	minute: "2-digit",
})

const scoreOf = ({ scoreBlue, scoreOrange }: Edited) =>
	`${scoreBlue}:${scoreOrange}`
const lengthOf = ({ durationMs }: Edited) =>
	durationMs === null ? "no length" : `${Math.round(durationMs / 60_000)} min`
const seatsOf = ({ blue, orange }: Edited) =>
	[blue.join("+"), orange.join("+")].join(" ")
const membersOf = ({ blue, orange }: Edited) =>
	seatsOf({ blue: blue.toSorted(), orange: orange.toSorted() } as Edited)
const swapsOf = ({ roleSwaps }: Edited) =>
	roleSwaps
		.map((swap) => `${swap.side} ${swap.scoreBlue}:${swap.scoreOrange}`)
		.join(" ")

// What an edit changed, so the history says what undoing it would bring back.
export const describeEdit = ({ before, after }: DescribeEditParams) => {
	const differs = (of: (match: Edited) => string) => of(before) !== of(after)
	const change = (of: (match: Edited) => string) =>
		differs(of) ? [`${of(before)} → ${of(after)}`] : []
	const parts = [
		...change(scoreOf),
		...(differs(membersOf)
			? ["new lineup"]
			: differs(seatsOf)
				? ["new positions"]
				: []),
		...(differs(swapsOf) ? ["position swaps"] : []),
		...change(({ playedAt }) => moment.format(playedAt)),
		...change(lengthOf),
		...(before.tournamentId === after.tournamentId ? [] : ["tournament"]),
	]
	return parts.length === 0 ? "" : ` (${parts.join(", ")})`
}
