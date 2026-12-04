import { Link } from "@tanstack/react-router"
import { PlayerAvatar } from "@/components/player-avatar"
import type { LeaderboardRow } from "@/lib/api-types"
import { FormChip } from "./form-chip"

type LeaderboardListProps = { rows: LeaderboardRow[] }

export const LeaderboardList = ({ rows }: LeaderboardListProps) => (
	<ul>
		{rows.map((row) => (
			<li key={row.playerId} className="border-t">
				<Link
					to="/hraci/$id"
					params={{ id: row.playerId }}
					className="flex items-center gap-3 px-4 py-[9px]"
				>
					<span className="w-3.5 text-right font-mono text-[13px] text-muted-foreground">
						{row.rank}
					</span>
					<PlayerAvatar initials={row.initials} />
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="truncate font-medium">{row.name}</span>
						<span className="text-xs text-muted-foreground">
							{row.won} V · {row.lost} P
						</span>
					</span>
					<span className="flex flex-col items-end gap-1">
						<span className="font-mono text-sm font-semibold">
							{row.rating}
						</span>
						<span className="flex gap-[3px]">
							{row.form.map((result, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: form is a fixed-order list of results
								<FormChip key={index} result={result} />
							))}
						</span>
					</span>
				</Link>
			</li>
		))}
	</ul>
)
