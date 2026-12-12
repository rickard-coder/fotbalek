import { Link } from "@tanstack/react-router"
import type { PositionEloRow } from "@/lib/api-types"
import { plural } from "@/lib/plural"

type PositionEloListProps = { rows: PositionEloRow[] }

export const NoPositionMatches = () => (
	<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
		Zatím žádný zápas 2 na 2 s pozicemi.
	</p>
)

export const PositionEloList = ({ rows }: PositionEloListProps) => {
	if (rows.length === 0) return <NoPositionMatches />

	return (
		<ol>
			{rows.map((row, index) => (
				<li key={row.playerId} className="border-t">
					<Link
						to="/hraci/$id"
						params={{ id: row.playerId }}
						className="flex items-center gap-3 px-4 py-2"
					>
						<span className="w-5 shrink-0 text-right font-mono text-[13px] text-muted-foreground">
							{index + 1}
						</span>
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="truncate font-medium">{row.name}</span>
							<span className="text-xs text-muted-foreground">
								{row.played}{" "}
								{plural({
									count: row.played,
									one: "zápas",
									few: "zápasy",
									many: "zápasů",
								})}
							</span>
						</span>
						<span className="shrink-0 font-mono text-sm font-semibold">
							{row.rating}
						</span>
					</Link>
				</li>
			))}
		</ol>
	)
}
