import { dayLabel } from "../../lib/format"
import { plural } from "../../lib/plural"
import { clockTime } from "./format-match-meta"

type OptionsSummaryParams = {
	playedAt: number
	now: number
	minutes: number | null
	// null when no side is a pair, so swaps cannot happen.
	swaps: number | null
	tournament: string | null
}

// The second line of a closed "More options", e.g. "Today 13:20 · 14 min · 1 swap".
export const optionsSummary = ({
	playedAt,
	now,
	minutes,
	swaps,
	tournament,
}: OptionsSummaryParams) =>
	[
		Number.isNaN(playedAt)
			? "Invalid date"
			: `${dayLabel({ ts: playedAt, now })} ${clockTime(playedAt)}`,
		minutes === null ? "no length" : `${minutes} min`,
		...(swaps === null
			? []
			: [
					swaps === 0
						? "no swaps"
						: `${swaps} ${plural({ count: swaps, one: "swap", other: "swaps" })}`,
				]),
		...(tournament ? [tournament] : []),
	].join(" · ")

type MustOpenOptionsParams = {
	validDate: boolean
	validMinutes: boolean
	swapsOk: boolean
}

// A field that fails its check is never hidden, so a disabled submit always
// shows its reason.
export const mustOpenOptions = ({
	validDate,
	validMinutes,
	swapsOk,
}: MustOpenOptionsParams) => !validDate || !validMinutes || !swapsOk
