import { dayLabel } from "../../lib/format"
import { whenLabel } from "../history/when-label"
import { clockTime } from "../matches/format-match-meta"

const HOUR_MS = 3_600_000

type PlayedLabelParams = { at: number; now: number }

// How long ago a match was played: "12 min ago" within the hour, "today 11:32"
// or "yesterday 16:40", then the day, "Wed 16 Dec".
export const playedLabel = ({ at, now }: PlayedLabelParams) => {
	const ago = now - at
	if (ago >= 0 && ago < HOUR_MS) return whenLabel({ at, now })
	const day = dayLabel({ ts: at, now })
	if (day === "Today" || day === "Yesterday") {
		return `${day.toLowerCase()} ${clockTime(at)}`
	}
	return day
}
