import type { PlayerProfile } from "../../lib/api-types"
import { formatScore } from "../../lib/format"

type LeagueSummaryParams = Pick<
	PlayerProfile,
	"rank" | "leagueSize" | "won" | "lost" | "goalsFor" | "goalsAgainst"
>

// The line under the profile tiles, e.g. "#1 of 6 · 14 W · 6 L · goals 182:131".
export const leagueSummary = ({
	rank,
	leagueSize,
	won,
	lost,
	goalsFor,
	goalsAgainst,
}: LeagueSummaryParams) =>
	[
		...(rank === null ? [] : [`#${rank} of ${leagueSize}`]),
		`${won} W · ${lost} L`,
		`goals ${formatScore(goalsFor, goalsAgainst)}`,
	].join(" · ")
