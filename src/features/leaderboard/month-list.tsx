import { cn } from "@/lib/utils"
import { signedGain } from "./captions"
import { RankedRow } from "./ranked-row"
import type { MonthRow } from "./use-month-leaderboard"

const gainTone = (gain: number) => {
	if (gain > 0) return "text-green-700 dark:text-green-400"
	if (gain < 0) return "text-red-700 dark:text-red-400"
	return "text-muted-foreground"
}

type MonthListProps = { rows: MonthRow[] }

export const MonthList = ({ rows }: MonthListProps) => (
	<ul>
		{rows.map((row) => (
			<RankedRow key={row.playerId} {...row}>
				<span
					className={cn("font-mono text-sm font-semibold", gainTone(row.gain))}
				>
					{signedGain(row.gain)}
				</span>
				<span className="h-4 text-xs leading-4 text-muted-foreground tabular-nums">
					ELO {row.rating}
				</span>
			</RankedRow>
		))}
	</ul>
)
