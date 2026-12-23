import { Link, useParams } from "@tanstack/react-router"
import { Link2, Pencil } from "lucide-react"
import { useState } from "react"
import { LoadError } from "@/components/load-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { isRefusal } from "@/lib/api"
import type { TournamentDetail } from "@/lib/api-types"
import { copyText } from "@/lib/copy-text"
import { modeLabel } from "@/lib/modes"
import { mayRunTournament } from "@/lib/permissions"
import { plural } from "@/lib/plural"
import { useMe } from "@/lib/use-me"
import { cn } from "@/lib/utils"
import { BracketView } from "./bracket-view"
import { EditTournamentSheet } from "./edit-tournament-sheet"
import { PauseRunningDialog } from "./pause-running-dialog"
import { ScheduleLists } from "./schedule-lists"
import { StandingsTable } from "./standings-table"
import { entrantCount, formatLabel } from "./tournament-formats"
import { usePlayPairing } from "./use-play-pairing"
import { useTournament } from "./use-tournament"
import { useTournamentActions } from "./use-tournament-actions"
import { WinnerLine } from "./winner-line"

// How many of the group play the bracket.
const QUALIFYING = 4

type TournamentLoadedProps = { detail: TournamentDetail }

const TournamentLoaded = ({ detail }: TournamentLoadedProps) => {
	const me = useMe()
	const [editing, setEditing] = useState(false)
	const canRun = mayRunTournament({
		viewer: me.data,
		tournament: detail.tournament,
	})
	const { tournament, entrants, standings, schedule, bracket, groupProgress } =
		detail
	const pairings = usePlayPairing({ tournament, entrants })
	const actions = useTournamentActions({
		id: tournament.id,
		version: tournament.version,
	})
	const active = entrants.filter(({ removedAt }) => removedAt === null)
	const groupDone =
		groupProgress.total === 0 || groupProgress.played === groupProgress.total
	const hasBracket = tournament.format !== "round_robin"
	const hasGroup = tournament.format !== "knockout"
	const someDropOut = hasGroup && hasBracket && standings.length > QUALIFYING
	const percent =
		groupProgress.total === 0
			? 0
			: Math.round((groupProgress.played / groupProgress.total) * 100)

	return (
		<div className="flex flex-col gap-6 lg:relative lg:left-1/2 lg:w-[min(72rem,calc(100vw-2.5rem))] lg:-translate-x-1/2">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex min-w-0 flex-col gap-2">
					<span className="text-[13px] text-muted-foreground">
						<Link to="/turnaje" className="hover:underline">
							Tournaments
						</Link>
					</span>
					<h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
						{tournament.name}
					</h1>
					{tournament.winner !== null && (
						<WinnerLine mode={tournament.mode} winner={tournament.winner} />
					)}
					<div className="flex flex-wrap gap-1.5">
						<Badge className="rounded-md">
							{formatLabel(tournament.format)}
						</Badge>
						<Badge variant="outline" className="rounded-md">
							{entrantCount({ mode: tournament.mode, count: active.length })}
						</Badge>
						<Badge variant="outline" className="rounded-md">
							{modeLabel(tournament.mode)}
						</Badge>
						{tournament.finished && tournament.winner === null && (
							<Badge variant="secondary" className="rounded-md">
								Finished
							</Badge>
						)}
					</div>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						onClick={() =>
							copyText(`${window.location.origin}/turnaje/${tournament.id}`)
						}
					>
						<Link2 />
						Share link
					</Button>
					{canRun && (
						<Button variant="outline" onClick={() => setEditing(true)}>
							<Pencil />
							Edit
						</Button>
					)}
				</div>
			</div>
			{hasGroup && (
				<div className="flex flex-col gap-1.5">
					<span className="text-[13px] font-medium">
						Group: {groupProgress.played} of {groupProgress.total}{" "}
						{plural({
							count: groupProgress.total,
							one: "match",
							other: "matches",
						})}
					</span>
					<div
						role="progressbar"
						aria-label="Group matches played"
						aria-valuenow={groupProgress.played}
						aria-valuemin={0}
						aria-valuemax={groupProgress.total}
						className="h-2 overflow-hidden rounded-full bg-muted"
					>
						<div
							className="h-full rounded-full bg-primary"
							style={{ width: `${percent}%` }}
						/>
					</div>
				</div>
			)}
			<div
				className={cn(
					"flex flex-col items-start gap-6",
					hasGroup && "lg:flex-row",
				)}
			>
				<div className="flex w-full min-w-0 flex-col gap-6 lg:flex-[3]">
					{hasGroup && (
						<section className="rounded-xl border bg-card shadow-xs">
							<h2 className="px-5 pt-4 pb-2 text-base font-semibold">Group</h2>
							<StandingsTable
								standings={standings}
								entrants={entrants}
								qualifying={someDropOut ? QUALIFYING : null}
							/>
							{someDropOut && (
								<div className="flex items-center gap-2 border-t px-5 pt-2.5 pb-3.5 text-xs text-muted-foreground">
									<span className="w-6 border-t-2 border-dashed border-muted-foreground/60" />
									Top {QUALIFYING} go to the bracket
								</div>
							)}
						</section>
					)}
					<ScheduleLists
						schedule={schedule}
						bracket={bracket}
						canPlay={me.data != null}
						playing={pairings.playing}
						onPlay={pairings.play}
					/>
				</div>
				{hasBracket && (
					<section
						className={cn(
							"flex w-full min-w-0 flex-col gap-3.5 rounded-xl border bg-card px-5 pt-4 pb-5 shadow-xs",
							hasGroup ? "lg:flex-[2]" : "lg:order-first",
						)}
					>
						<div className="flex items-baseline justify-between">
							<h2 className="text-base font-semibold">Bracket</h2>
							{!groupDone && (
								<span className="text-xs text-muted-foreground">
									by current standings
								</span>
							)}
						</div>
						<BracketView
							bracket={bracket}
							entrants={entrants}
							editable={canRun && !tournament.bracketStarted && groupDone}
							onReorder={(entrantIds) =>
								actions.setBracketOrder.mutate({ entrantIds })
							}
						/>
					</section>
				)}
			</div>
			<PauseRunningDialog
				running={pairings.running}
				open={pairings.asking}
				onOpenChange={pairings.setAsking}
				onConfirm={pairings.confirm}
			/>
			{canRun && (
				<EditTournamentSheet
					open={editing}
					onOpenChange={setEditing}
					detail={detail}
					actions={actions}
				/>
			)}
		</div>
	)
}

export const TournamentPage = () => {
	const { id } = useParams({ from: "/turnaje/$id" })
	const tournament = useTournament(id)

	if (tournament.isPending) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Loading…
			</p>
		)
	}
	if (isRefusal(tournament.error)) {
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<h1 className="text-lg font-semibold">{tournament.error?.message}</h1>
				<Link to="/turnaje" className="text-sm underline">
					All tournaments
				</Link>
			</div>
		)
	}
	if (!tournament.data) {
		return <LoadError error={tournament.error} onRetry={tournament.refetch} />
	}
	return <TournamentLoaded detail={tournament.data} />
}
