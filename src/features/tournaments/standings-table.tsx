import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table"
import type { TournamentDetail } from "@/lib/api-types"
import { initialsOf } from "@/lib/initials"
import { cn } from "@/lib/utils"

type StandingsTableProps = {
	standings: TournamentDetail["standings"]
	entrants: TournamentDetail["entrants"]
	// How many go on, when some don't: the line is drawn under them.
	qualifying: number | null
}

const signed = (diff: number) =>
	diff > 0 ? `+${diff}` : diff < 0 ? `−${Math.abs(diff)}` : "0"

// On a phone the points must fit next to the name, so these wait for a wider
// screen.
const WIDE = "hidden sm:table-cell"
const FIGURE = "px-1.5 text-right sm:px-2"

type FigureHeadProps = { short: string; full: string; className: string }

const FigureHead = ({ short, full, className }: FigureHeadProps) => (
	<TableHead className={cn(FIGURE, className)} title={full}>
		<span aria-hidden="true">{short}</span>
		<span className="sr-only">{full}</span>
	</TableHead>
)

export const StandingsTable = ({
	standings,
	entrants,
	qualifying,
}: StandingsTableProps) => {
	// A pair by both first names, a lone player as everywhere else.
	const initials = (entrantId: string) => {
		const names =
			entrants
				.find(({ id }) => id === entrantId)
				?.players.map(({ name }) => name) ?? []
		return initialsOf(
			names.length > 1
				? names.map((name) => name.split(" ")[0]).join(" ")
				: names.join(""),
		)
	}

	return (
		<Table className="table-fixed" aria-label="Group standings">
			<TableHeader>
				<TableRow className="hover:bg-transparent">
					<TableHead className="w-10 pr-0 pl-5 sm:w-12">#</TableHead>
					<TableHead>Name</TableHead>
					<FigureHead
						short="MP"
						full="Matches played"
						className="w-9 sm:w-12"
					/>
					<FigureHead short="W" full="Wins" className={cn(WIDE, "w-10")} />
					<FigureHead short="L" full="Losses" className={cn(WIDE, "w-10")} />
					<TableHead className={cn(FIGURE, WIDE, "w-20")}>Goals</TableHead>
					<FigureHead
						short="Diff"
						full="Goal difference"
						className="w-11 sm:w-14"
					/>
					<FigureHead
						short="Pts"
						full="Points"
						className="w-[52px] pr-5 sm:w-16"
					/>
				</TableRow>
			</TableHeader>
			<TableBody className="font-mono">
				{standings.map((row, index) => (
					<TableRow
						key={row.entrantId}
						className={cn(
							"h-[52px]",
							index + 1 === qualifying &&
								"border-b-2 border-dashed border-b-muted-foreground/70",
						)}
					>
						<TableCell className="pr-0 pl-5 text-muted-foreground">
							{index + 1}
						</TableCell>
						<TableCell className="font-sans">
							<span className="flex items-center gap-2.5">
								<span className="flex size-7 shrink-0 max-[359px]:hidden items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
									{initials(row.entrantId)}
								</span>
								<span className="truncate font-medium" title={row.label}>
									{row.label}
								</span>
							</span>
						</TableCell>
						<TableCell className={FIGURE}>{row.played}</TableCell>
						<TableCell className={cn(FIGURE, WIDE)}>{row.won}</TableCell>
						<TableCell className={cn(FIGURE, WIDE)}>{row.lost}</TableCell>
						<TableCell className={cn(FIGURE, WIDE)}>
							{row.goalsFor}:{row.goalsAgainst}
						</TableCell>
						<TableCell className={cn(FIGURE, "text-muted-foreground")}>
							{signed(row.diff)}
						</TableCell>
						<TableCell className={cn(FIGURE, "pr-5 font-bold")}>
							{row.points}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	)
}
