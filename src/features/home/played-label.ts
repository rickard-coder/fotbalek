import { dayLabel } from "../../lib/format"
import { whenLabel } from "../history/when-label"
import { clockTime } from "../matches/format-match-meta"

const HOUR_MS = 3_600_000

type PlayedLabelParams = { at: number; now: number }

// How long ago a match was played: "před 12 min" within the hour, "dnes 11:32"
// or "včera 16:40", then the day, "středa 16. 12.".
export const playedLabel = ({ at, now }: PlayedLabelParams) => {
	const ago = now - at
	if (ago >= 0 && ago < HOUR_MS) return whenLabel({ at, now })
	const day = dayLabel({ ts: at, now })
	if (day === "Dnes" || day === "Včera") {
		return `${day.toLocaleLowerCase("cs")} ${clockTime(at)}`
	}
	return day
}
