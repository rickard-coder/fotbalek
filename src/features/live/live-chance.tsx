import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { useLeaderboard } from "@/features/leaderboard/use-leaderboard"
import { teamChances } from "@/features/match-setup/win-chance"
import { ChanceStrip } from "@/features/match-setup/win-chance-bar"
import type { LiveMatch } from "@/lib/api-types"

type LiveChanceProps = { match: LiveMatch }

const seatIds = (seats: LiveMatch["blue"]) => seats.map((seat) => seat.id)

// The chance before the match: the league counts the match only once it is
// finished, so the score doesn't move it. Hidden from then on.
export const LiveChance = ({ match }: LiveChanceProps) => {
	const queryClient = useQueryClient()
	const { mode } = match
	const leaderboard = useLeaderboard({ mode })
	const finished = match.status === "finished"
	const wasFinished = useRef<boolean | null>(null)

	useEffect(() => {
		// Finishing, or reopening, moves the league. Dropping the old ratings
		// keeps them off an Odveta, or a reopened match, while new ones load.
		if (wasFinished.current !== null && wasFinished.current !== finished) {
			queryClient.resetQueries({ queryKey: ["leaderboard", mode] })
		}
		wasFinished.current = finished
	}, [finished, mode, queryClient])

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
