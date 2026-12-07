import type { Mode } from "@/features/match-setup/slots"
import { durationLabel } from "../../lib/duration-label"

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
		mode === "1v1" ? "1 na 1" : "2 na 2",
		...(durationMs === null ? [] : [durationLabel(durationMs)]),
	].join(" · ")
