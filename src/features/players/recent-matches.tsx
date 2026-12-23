import { FormChip } from "@/features/leaderboard/form-chip"
import { EloDelta } from "@/features/matches/elo-delta"
import type { PlayerProfile } from "@/lib/api-types"
import { dayLabel, formatScore } from "@/lib/format"
import { modeLabel } from "@/lib/modes"
import { teamLabel } from "@/lib/team-label"

type RecentMatchesProps = {
	playerId: string
	matches: PlayerProfile["recent"]
}

const names = (seats: { name: string }[]) =>
	teamLabel(seats.map((seat) => seat.name))

export const RecentMatches = ({ playerId, matches }: RecentMatchesProps) => {
	const now = Date.now()

	return (
		<section className="flex flex-col">
			<h2 className="mb-1.5 text-[15px] font-semibold">Recent matches</h2>
			{matches.length === 0 && (
				<p className="border-t py-4 text-sm text-muted-foreground">
					No matches yet.
				</p>
			)}
			{matches.map((match) => {
				const mine = match.blue.some((seat) => seat.id === playerId)
					? match.blue
					: match.orange
				const theirs = mine === match.blue ? match.orange : match.blue
				const own = mine === match.blue ? match.scoreBlue : match.scoreOrange
				const other = mine === match.blue ? match.scoreOrange : match.scoreBlue
				const detail = `${names(mine)} vs ${names(theirs)}`

				return (
					<div
						key={match.id}
						className="flex min-h-11 items-center gap-2.5 border-t py-1.5"
					>
						<FormChip result={match.won ? "W" : "L"} size="md" />
						<span className="flex shrink-0 items-baseline gap-1.5">
							<span className="w-9 font-mono font-semibold">
								{formatScore(own, other)}
							</span>
							{match.ratingChange !== null && (
								<EloDelta change={match.ratingChange} className="w-[26px]" />
							)}
						</span>
						<span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-2.5">
							<span className="text-[13px] leading-snug text-foreground/80 wrap-anywhere">
								{detail}
							</span>
							<span className="shrink-0 text-xs text-muted-foreground">
								{dayLabel({ ts: match.playedAt, now })} ·{" "}
								{modeLabel(match.mode)}
							</span>
						</span>
					</div>
				)
			})}
		</section>
	)
}
