import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import type { TournamentDetail } from "@/lib/api-types"
import { cn } from "@/lib/utils"

type StandingsTableProps = {
	standings: TournamentDetail["standings"]
	entrants: TournamentDetail["entrants"]
	qualifying: number | null
}

const signed = (diff: number) =>
	diff > 0 ? `+${diff}` : diff < 0 ? `−${Math.abs(diff)}` : "0"

export const StandingsTable = ({
	standings,
	entrants,
	qualifying,
}: StandingsTableProps) => {
	const initialsOf = (entrantId: string) =>
		entrants
			.find(({ id }) => id === entrantId)
			?.players.map(({ name }) => name[0]?.toUpperCase())
			.join("") ?? ""

	return (
		<Table className="min-w-[520px]" aria-label="Pořadí ve skupině">
			<TableHeader>
				<TableRow className="hover:bg-transparent">
					<TableHead className="w-12 pl-5">#</TableHead>
					<TableHead>Hráč</TableHead>
					<TableHead className="text-right">Z</TableHead>
					<TableHead className="text-right">V</TableHead>
					<TableHead className="text-right">P</TableHead>
					<TableHead className="text-right">Góly</TableHead>
					<TableHead className="text-right">Rozdíl</TableHead>
					<TableHead className="pr-5 text-right">Body</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody className="font-mono">
				{standings.map((row, index) => (
					<TableRow
						key={row.entrantId}
						className={cn(
							"h-[52px]",
							index === (qualifying ?? 0) - 1 &&
								"border-b-2 border-dashed border-b-muted-foreground/70",
						)}
					>
						<TableCell className="pl-5 text-muted-foreground">
							{index + 1}
						</TableCell>
						<TableCell className="font-sans">
							<span className="flex items-center gap-2.5">
								<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
									{initialsOf(row.entrantId)}
								</span>
								<span className="font-medium">{row.label}</span>
							</span>
						</TableCell>
						<TableCell className="text-right">{row.played}</TableCell>
						<TableCell className="text-right">{row.won}</TableCell>
						<TableCell className="text-right">{row.lost}</TableCell>
						<TableCell className="text-right">
							{row.goalsFor}:{row.goalsAgainst}
						</TableCell>
						<TableCell className="text-right text-muted-foreground">
							{signed(row.diff)}
						</TableCell>
						<TableCell className="pr-5 text-right font-bold">
							{row.points}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}
