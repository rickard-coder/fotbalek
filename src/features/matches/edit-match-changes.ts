import type { Mode } from "@/features/match-setup/slots"
import type { MatchItem } from "@/lib/api-types"
import { fromLocalInput, toLocalInput } from "../../lib/local-datetime"

type EditForm = {
	mode: Mode
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
	playedAt: string
	minutes: string
	tournamentId: string | null
}

type EditMatchChangesParams = { match: MatchItem; form: EditForm }

const same = (left: string[], right: string[]) =>
	left.length === right.length && left.every((id, index) => id === right[index])

export const originalMinutes = (durationMs: number | null) =>
	durationMs === null ? "" : String(Math.round(durationMs / 60_000))

export const editMatchChanges = ({ match, form }: EditMatchChangesParams) => {
	const lineupChanged =
		form.mode !== match.mode ||
		!same(
			form.blue,
			match.blue.map(({ id }) => id),
		) ||
		!same(
			form.orange,
			match.orange.map(({ id }) => id),
		)
	const duration = Number.parseInt(form.minutes, 10)
	return {
		...(form.mode !== match.mode ? { mode: form.mode } : {}),
		...(lineupChanged ? { blue: form.blue, orange: form.orange } : {}),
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
	}
}
