import { ArrowRight } from "lucide-react"
import { EloDelta } from "@/features/matches/elo-delta"
import type { LiveMatch } from "@/lib/api-types"
import { modeLabel } from "@/lib/modes"
import { cn } from "@/lib/utils"

type RatingChangeListProps = { match: LiveMatch }

// Each player's league rating before → after the finished match, blue first.
export const RatingChangeList = ({ match }: RatingChangeListProps) => {
	if (!match.ratingChanges) return null
	const seats = [
		...match.blue.map((seat) => ({ ...seat, color: "bg-team-blue" })),
		...match.orange.map((seat) => ({ ...seat, color: "bg-team-orange" })),
	]

	return (
		<ul
			aria-label={`Změna ELO v lize ${modeLabel(match.mode)}`}
			className="flex flex-col gap-0.5 border-t pt-2"
		>
			{match.ratingChanges.map((row) => {
				const seat = seats.find((found) => found.id === row.playerId)
				return (
					<li
						key={row.playerId}
						className="grid min-h-[22px] grid-cols-[8px_minmax(0,1fr)_auto_34px] items-center gap-2 text-[13px]"
					>
						<span className={cn("size-2 rounded-[2px]", seat?.color)} />
						<span className="truncate font-medium">{seat?.name}</span>
						{/* An icon, as the app's font has no "→". */}
						<span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
							{row.before}
							<ArrowRight aria-hidden="true" className="size-3" />
							<span className="sr-only">na</span>
							{row.after}
						</span>
						<EloDelta
							change={row.change}
							className="text-right text-[13px] font-semibold"
						/>
					</li>
				)
			})}
		</ul>
	)
}
