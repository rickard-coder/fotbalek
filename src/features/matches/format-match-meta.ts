import { durationLabel } from "../../lib/duration-label"
import { type Mode, modeLabel } from "../../lib/modes"

const clock = new Intl.DateTimeFormat("cs-CZ", {
	timeZone: "Europe/Prague",
	hour: "numeric",
	minute: "2-digit",
})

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
		clock.format(playedAt),
		modeLabel(mode),
		...(durationMs === null ? [] : [durationLabel(durationMs)]),
	].join(" · ")
