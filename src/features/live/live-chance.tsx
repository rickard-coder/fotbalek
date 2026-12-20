import { useQuery } from "@tanstack/react-query"
import { fetchLeaderboard } from "@/features/leaderboard/use-leaderboard"
import { teamChances } from "@/features/match-setup/win-chance"
import { ChanceStrip } from "@/features/match-setup/win-chance-bar"
import type { LiveMatch } from "@/lib/api-types"

type LiveChanceProps = { match: LiveMatch }

const seatIds = (seats: LiveMatch["blue"]) => seats.map((seat) => seat.id)

// The chance before the match: the league counts the match only once it is
// finished, so while it is in play the ratings are the ones from before it.
// They are kept with the match and asked for only until it ends: a reopened
// match shows them again, an Odveta asks afresh, and a finished page polls
// nothing. Hidden once the match is finished.
export const LiveChance = ({ match }: LiveChanceProps) => {
	const { mode } = match
	const finished = match.status === "finished"
	const leaderboard = useQuery({
		queryKey: ["live", match.id, "chance"],
		queryFn: () => fetchLeaderboard(mode),
		enabled: !finished,
	})

	if (finished) return null
	if (!leaderboard.data) {
		// Holds the row's place, so the score panels don't jump when it arrives.
		return leaderboard.isPending ? (
			<div aria-hidden="true" className="-mt-2 h-4" />
		) : null
	}

	const chances = teamChances({
		ratings: leaderboard.data.rows,
		blue: seatIds(match.blue),
		orange: seatIds(match.orange),
	})

	return (
		<div
			role="img"
			aria-label={`Šance na výhru před zápasem podle ELO: Modří ${chances.blue} %, Oranžoví ${chances.orange} %`}
			className="-mt-2 flex h-4 items-center gap-2 text-xs tabular-nums"
		>
			<span className="text-muted-foreground">Šance</span>
			<span className="font-semibold text-team-blue">{chances.blue} %</span>
			<ChanceStrip blue={chances.blue} className="h-1 flex-1" />
			<span className="font-semibold text-team-orange">{chances.orange} %</span>
		</div>
	)
}
