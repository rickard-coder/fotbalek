import type { LeaderboardRow } from "@/lib/api-types"
import { FormChip } from "./form-chip"
import { RankedRow } from "./ranked-row"

type LeaderboardListProps = { rows: LeaderboardRow[] }

export const LeaderboardList = ({ rows }: LeaderboardListProps) => (
	<ul>
		{rows.map((row) => (
			<RankedRow key={row.playerId} {...row}>
				<span className="font-mono text-sm font-semibold">{row.rating}</span>
				<span className="flex gap-[3px]">
					{row.form.map((result, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: form is a fixed-order list of results
						<FormChip key={index} result={result} />
					))}
				</span>
			</RankedRow>
		))}
	</ul>
)
