import { durationLabel } from "../../lib/duration-label"
import { formatMoment } from "../../lib/format"
import { type Mode, modeLabel } from "../../lib/modes"

const clock = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	hour: "numeric",
	minute: "2-digit",
})

// The Prague wall-clock time of a moment, e.g. "9:41".
export const clockTime = (ms: number) => formatMoment(clock, ms)

type FormatMatchMetaParams = {
	mode: Mode
	playedAt: number
	durationMs: number | null
}

export const formatMatchMeta = ({
	mode,
	playedAt,
	durationMs,
}: FormatMatchMetaParams) =>
	[
		clockTime(playedAt),
		modeLabel(mode),
		...(durationMs === null ? [] : [durationLabel(durationMs)]),
	].join(" · ")
