import type { PlayerProfile } from "../../lib/api-types"
import { formatScore } from "../../lib/format"
import { plural } from "../../lib/plural"

type LeagueSummaryParams = Pick<
	PlayerProfile,
	"rank" | "leagueSize" | "won" | "lost" | "goalsFor" | "goalsAgainst"
>

// The line under the profile tiles, e.g. "1. místo z 6 hráčů · 14 V · 6 P · góly 182:131".
export const leagueSummary = ({
	rank,
	leagueSize,
	won,
	lost,
	goalsFor,
	goalsAgainst,
}: LeagueSummaryParams) =>
	[
		...(rank === null
			? []
			: [
					`${rank}. místo z ${leagueSize} ${plural({ count: leagueSize, one: "hráče", few: "hráčů", many: "hráčů" })}`,
				]),
		`${won} V · ${lost} P`,
		`góly ${formatScore(goalsFor, goalsAgainst)}`,
	].join(" · ")
