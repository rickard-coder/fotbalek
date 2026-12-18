import type { PlayerProfile } from "../../lib/api-types"
import { formatScore } from "../../lib/format"

type LeagueSummaryParams = Pick<
	PlayerProfile,
	"rank" | "leagueSize" | "won" | "lost" | "goalsFor" | "goalsAgainst"
>

// The line under the profile tiles, e.g. "1. místo z 6 · 14 V · 6 P · góly 182:131".
export const leagueSummary = ({
	rank,
	leagueSize,
	won,
	lost,
	goalsFor,
	goalsAgainst,
}: LeagueSummaryParams) =>
	[
		...(rank === null ? [] : [`${rank}. místo z ${leagueSize}`]),
		`${won} V · ${lost} P`,
		`góly ${formatScore(goalsFor, goalsAgainst)}`,
	].join(" · ")
