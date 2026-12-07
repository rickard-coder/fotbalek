import { Link } from "@tanstack/react-router"
import { MoreHorizontal, Pencil, RotateCcw, Trash2, Trophy } from "lucide-react"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useStartLive } from "@/features/match-setup/use-start-live"
import type { MatchItem } from "@/lib/api-types"
import { matchSummary } from "@/lib/match-summary"
import { mayChangeMatch } from "@/lib/permissions"
import { teamLabel } from "@/lib/team-label"
import { cn } from "@/lib/utils"
import type { Viewer } from "../../../worker/domain/permissions"
import { AssignTournamentDialog } from "./assign-tournament-dialog"
import { DeleteMatchDialog } from "./delete-match-dialog"
import { formatMatchMeta } from "./format-match-meta"
import { useDeleteMatch } from "./use-delete-match"

type TeamLineProps = {
	color: string
	names: string
	score: number
	won: boolean
}

const TeamLine = ({ color, names, score, won }: TeamLineProps) => (
	<div className="flex items-center justify-between py-[2px]">
		<span className="flex min-w-0 items-center gap-2 text-sm font-medium">
			<span className={cn("size-2 shrink-0 rounded-[2px]", color)} />
			<span className={cn("truncate", won && "font-semibold")}>{names}</span>
		</span>
		<span
			className={cn(
				"font-mono text-base font-semibold",
				!won && "text-muted-foreground",
			)}
		>
			{score}
		</span>
	</div>
)

type MatchRowProps = {
	match: MatchItem
	tournamentName: string | null
	viewer: Viewer | null | undefined
}

const joined = (seats: { name: string }[]) =>
	teamLabel(seats.map((seat) => seat.name))

export const MatchRow = ({ match, tournamentName, viewer }: MatchRowProps) => {
	const signedIn = viewer != null
	const canChange = mayChangeMatch({ viewer, match })
	const [assigning, setAssigning] = useState(false)
	const [deleting, setDeleting] = useState(false)
	const rematch = useStartLive()
	const remove = useDeleteMatch()
	const summary = matchSummary({
		blue: match.blue.map((seat) => seat.name),
		orange: match.orange.map((seat) => seat.name),
		scoreBlue: match.scoreBlue,
		scoreOrange: match.scoreOrange,
	})

	return (
		<div className="flex items-start gap-1 border-t py-2.5">
			<div className="min-w-0 flex-1">
				<div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
					{formatMatchMeta(match)}
					{match.edited && <Badge variant="secondary">upraveno</Badge>}
					{tournamentName && (
						<Badge variant="outline" className="gap-1">
							<Trophy className="size-3" aria-hidden="true" />
							{tournamentName}
						</Badge>
					)}
				</div>
				<TeamLine
					color="bg-team-blue"
					names={joined(match.blue)}
					score={match.scoreBlue}
					won={match.scoreBlue > match.scoreOrange}
				/>
				<TeamLine
					color="bg-team-orange"
					names={joined(match.orange)}
					score={match.scoreOrange}
					won={match.scoreOrange > match.scoreBlue}
				/>
			</div>
			{signedIn && (
				<>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="icon" aria-label="Akce zápasu">
								<MoreHorizontal />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{canChange && (
								<DropdownMenuItem asChild>
									<Link to="/zapasy/$id/upravit" params={{ id: match.id }}>
										<Pencil />
										Upravit zápas
									</Link>
								</DropdownMenuItem>
							)}
							{canChange && match.mode !== "2v1" && (
								<DropdownMenuItem onSelect={() => setAssigning(true)}>
									<Trophy />
									Přiřadit k turnaji
								</DropdownMenuItem>
							)}
							<DropdownMenuItem
								onSelect={() =>
									rematch.mutate({
										mode: match.mode,
										blue: match.blue.map((seat) => seat.id),
										orange: match.orange.map((seat) => seat.id),
									})
								}
							>
								<RotateCcw />
								Hrát odvetu
							</DropdownMenuItem>
							{canChange && (
								<>
									<DropdownMenuSeparator />
									<DropdownMenuItem
										variant="destructive"
										onSelect={() => setDeleting(true)}
									>
										<Trash2 />
										Smazat
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
					<AssignTournamentDialog
						match={match}
						open={assigning}
						onOpenChange={setAssigning}
					/>
					<DeleteMatchDialog
						open={deleting}
						summary={summary}
						onOpenChange={setDeleting}
						onConfirm={() => remove.mutate(match.id)}
					/>
				</>
			)}
		</div>
	)
}
