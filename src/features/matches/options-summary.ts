import { dayLabel } from "../../lib/format"
import { clockTime } from "./format-match-meta"

type OptionsSummaryParams = {
	playedAt: number
	now: number
	minutes: number | null
	// null when no side is a pair, so swaps cannot happen.
	swaps: number | null
	tournament: string | null
}

// The second line of a closed "Další možnosti", e.g. "Dnes 13:20 · 14 min · 1 prohození".
export const optionsSummary = ({
	playedAt,
	now,
	minutes,
	swaps,
	tournament,
}: OptionsSummaryParams) =>
	[
		Number.isNaN(playedAt)
			? "Neplatné datum"
			: `${dayLabel({ ts: playedAt, now })} ${clockTime(playedAt)}`,
		minutes === null ? "bez délky" : `${minutes} min`,
		...(swaps === null
			? []
			: [swaps === 0 ? "bez prohození" : `${swaps} prohození`]),
		...(tournament ? [tournament] : []),
	].join(" · ")

type MustOpenOptionsParams = { validDate: boolean; swapsOk: boolean }

// A field that fails its check is never hidden, so a disabled submit always
// shows its reason.
export const mustOpenOptions = ({
	validDate,
	swapsOk,
}: MustOpenOptionsParams) => !validDate || !swapsOk
