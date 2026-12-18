import { EloDelta } from "@/features/matches/elo-delta"
import type { MonthRow } from "@/lib/api-types"
import { RankedRow } from "./ranked-row"

type MonthListProps = { rows: MonthRow[] }

export const MonthList = ({ rows }: MonthListProps) => (
	<ul>
		{rows.map((row) => (
			<RankedRow key={row.playerId} {...row}>
				<EloDelta change={row.gain} className="text-sm font-semibold" />
				<span className="h-4 text-xs leading-4 text-muted-foreground tabular-nums">
					ELO {row.rating}
				</span>
			</RankedRow>
		))}
	</ul>
)
