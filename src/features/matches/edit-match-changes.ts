import type { Mode } from "@/features/match-setup/slots"
import type { MatchItem } from "@/lib/api-types"
import type { RoleSwap, Side } from "../../../worker/domain/positions"
import { normaliseRoleSwaps } from "../../../worker/domain/role-swaps"
import { fromLocalInput, toLocalInput } from "../../lib/local-datetime"
import { inPlayOrder, sameSwaps } from "./role-swaps"

type EditForm = {
	mode: Mode
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
	playedAt: string
	minutes: string
	tournamentId: string | null
	roleSwaps: RoleSwap[]
}

type EditMatchChangesParams = { match: MatchItem; form: EditForm }

const same = (left: string[], right: string[]) =>
	left.length === right.length && left.every((id, index) => id === right[index])

type ListedTournamentIdParams = {
	id: string | null
	listed: { id: string }[] | undefined
}

// A deleted tournament is no longer listed, so its match shows in none; until
// the list loads, the id stands.
export const listedTournamentId = ({ id, listed }: ListedTournamentIdParams) =>
	id === null || listed === undefined || listed.some((found) => found.id === id)
		? id
		: null

export const originalMinutes = (durationMs: number | null) =>
	durationMs === null ? "" : String(Math.round(durationMs / 60_000))

type StoredSwaps = Pick<MatchItem, "roleSwaps" | "scoreBlue" | "scoreOrange">

// The swaps the form starts from: the stored ones as the server keeps them on
// an edit, so a pair that cancels out or a swap at 10 logged before the rules
// does not block saving something else.
export const formSwapsOf = (match: StoredSwaps) =>
	normaliseRoleSwaps({
		swaps: match.roleSwaps,
		scoreBlue: match.scoreBlue,
		scoreOrange: match.scoreOrange,
	})

export const editMatchChanges = ({ match, form }: EditMatchChangesParams) => {
	const roleSwaps = inPlayOrder(form.roleSwaps)
	// Only a side that changed is sent; the other keeps its stored seats, so a
	// match from before positions gets none guessed. A swap on such a side saves
	// the positions the form shows for it.
	const sends = (side: Side) =>
		!same(
			form[side],
			match[side].map(({ id }) => id),
		) ||
		(roleSwaps.some((swap) => swap.side === side) &&
			match[side].every((seat) => seat.role === null))
	const duration = Number.parseInt(form.minutes, 10)
	return {
		...(form.mode !== match.mode ? { mode: form.mode } : {}),
		...(sends("blue") ? { blue: form.blue } : {}),
		...(sends("orange") ? { orange: form.orange } : {}),
		...(form.scoreBlue !== match.scoreBlue
			? { scoreBlue: form.scoreBlue }
			: {}),
		...(form.scoreOrange !== match.scoreOrange
			? { scoreOrange: form.scoreOrange }
			: {}),
		...(form.playedAt !== toLocalInput(match.playedAt)
			? { playedAt: fromLocalInput(form.playedAt) }
			: {}),
		...(form.minutes !== originalMinutes(match.durationMs)
			? { durationMinutes: duration > 0 ? duration : null }
			: {}),
		...(form.tournamentId !== match.tournamentId
			? { tournamentId: form.tournamentId }
			: {}),
		...(sameSwaps(roleSwaps, formSwapsOf(match)) ? {} : { roleSwaps }),
	}
}
