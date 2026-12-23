import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import type { PlayerProfile } from "@/lib/api-types"
import { formatPercent, formatScore } from "@/lib/format"
import { cn } from "@/lib/utils"

type PositionLine = NonNullable<PlayerProfile["positions"]>["defense"]

type PositionStatsProps = { positions: PlayerProfile["positions"] }

const HEAD = "h-8 px-1.5 text-right text-xs font-normal text-muted-foreground"

// A swap mid-match can leave goals in a position with no game counted there.
const winRateOf = ({ won, played }: PositionLine) =>
	played === 0 ? "—" : formatPercent(won / played)

export const PositionStats = ({ positions }: PositionStatsProps) => {
	if (!positions) return null

	const lines = [
		{ label: "Defense", line: positions.defense },
		{ label: "Attack", line: positions.attack },
	]

	return (
		<section className="flex flex-col">
			<h2 className="mb-1.5 text-[15px] font-semibold">Positions</h2>
			<div className="overflow-hidden rounded-xl border shadow-xs">
				<Table aria-label="Results by position">
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="h-8 w-full pr-1.5 pl-3.5">
								<span className="sr-only">Position</span>
							</TableHead>
							<TableHead className={HEAD}>Matches</TableHead>
							<TableHead className={HEAD}>W–L</TableHead>
							<TableHead className={HEAD}>Win rate</TableHead>
							<TableHead className={cn(HEAD, "pr-3.5")}>Goals</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody className="font-mono text-[13px]">
						{lines.map(({ label, line }) => (
							<TableRow key={label} className="h-11 hover:bg-transparent">
								<TableCell className="pr-1.5 pl-3.5 font-sans text-sm font-medium">
									{label}
								</TableCell>
								<TableCell className="px-1.5 text-right">
									{line.played}
								</TableCell>
								<TableCell className="px-1.5 text-right">
									{line.won}–{line.lost}
								</TableCell>
								<TableCell className="px-1.5 text-right">
									{winRateOf(line)}
								</TableCell>
								<TableCell className="pr-3.5 pl-1.5 text-right">
									{formatScore(line.goalsFor, line.goalsAgainst)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		</section>
	)
}
