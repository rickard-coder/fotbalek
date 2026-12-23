import { Link, useParams } from "@tanstack/react-router"
import { Link2, Pencil } from "lucide-react"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { TournamentDetail } from "@/lib/api-types"
import { copyText } from "@/lib/copy-text"
import { mayRunTournament } from "@/lib/permissions"
import { plural } from "@/lib/plural"
import { useMe } from "@/lib/use-me"
import { BracketView } from "./bracket-view"
import { EditTournamentSheet } from "./edit-tournament-sheet"
import { ScheduleLists } from "./schedule-lists"
import { StandingsTable } from "./standings-table"
import { formatLabel } from "./tournament-formats"
import { usePlayPairing } from "./use-play-pairing"
import { useTournament } from "./use-tournament"
import { useTournamentActions } from "./use-tournament-actions"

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
	const play = usePlayPairing({ tournament, entrants })
	const actions = useTournamentActions({
		id: tournament.id,
		version: tournament.version,
	})
	const active = entrants.filter(({ removedAt }) => removedAt === null)
	const groupDone =
		groupProgress.total === 0 || groupProgress.played === groupProgress.total
	const hasBracket = tournament.format !== "round_robin"
	const hasGroup = tournament.format !== "knockout"
	const unit = tournament.mode === "2v2"
	const percent =
		groupProgress.total === 0
			? 0
			: Math.round((groupProgress.played / groupProgress.total) * 100)

	return (
		<div className="flex flex-col gap-6 lg:relative lg:left-1/2 lg:w-[min(72rem,calc(100vw-2.5rem))] lg:-translate-x-1/2">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="flex flex-col gap-2">
					<span className="text-[13px] text-muted-foreground">
						<Link to="/turnaje" className="hover:underline">
							Turnaje
						</Link>
					</span>
					<h1 className="text-2xl font-semibold tracking-tight">
						{tournament.name}
					</h1>
					<div className="flex flex-wrap gap-1.5">
						<Badge className="rounded-md">
							{formatLabel(tournament.format)}
						</Badge>
						<Badge variant="outline" className="rounded-md">
							{active.length}{" "}
							{unit
								? plural({
										count: active.length,
										one: "dvojice",
										few: "dvojice",
										many: "dvojic",
									})
								: plural({
										count: active.length,
										one: "hráč",
										few: "hráči",
										many: "hráčů",
									})}
						</Badge>
						<Badge variant="outline" className="rounded-md">
							{unit ? "2 na 2" : "1 na 1"}
						</Badge>
						<Badge variant="outline" className="rounded-md">
							do 10, o 2 góly
						</Badge>
						{tournament.finished && (
							<Badge variant="secondary" className="rounded-md">
								Dokončen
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
						Sdílet odkaz
					</Button>
					{canRun && (
						<Button variant="outline" onClick={() => setEditing(true)}>
							<Pencil />
							Upravit
						</Button>
					)}
				</div>
			</div>
			{hasGroup && (
				<div className="flex flex-col gap-1.5">
					<div className="flex justify-between text-[13px]">
						<span className="font-medium">
							Skupina: {groupProgress.played} z {groupProgress.total} zápasů
						</span>
						{tournament.format === "group_knockout" && !groupDone && (
							<span className="text-muted-foreground">
								Pavouk začne po posledním zápase skupiny
							</span>
						)}
					</div>
					<div
						role="progressbar"
						aria-label="Odehrané zápasy skupiny"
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
			<div className="flex flex-col items-start gap-6 lg:flex-row">
				<div className="flex w-full min-w-0 flex-col gap-6 lg:flex-[3]">
					{hasGroup && (
						<section className="rounded-xl border bg-card shadow-xs">
							<div className="flex items-baseline justify-between px-5 pt-4 pb-2">
								<h2 className="text-base font-semibold">Skupina</h2>
								<span className="text-xs text-muted-foreground">
									výhra = 3 body
								</span>
							</div>
							<StandingsTable
								standings={standings}
								entrants={entrants}
								qualifying={tournament.format === "group_knockout" ? 4 : null}
							/>
							{tournament.format === "group_knockout" && (
								<div className="flex items-center gap-2 border-t px-5 pt-2.5 pb-3.5 text-xs text-muted-foreground">
									<span className="w-6 border-t-2 border-dashed border-muted-foreground/60" />
									Nad čarou: první čtyři postupují do pavouka
								</div>
							)}
						</section>
					)}
					<ScheduleLists
						schedule={schedule}
						canPlay={me.data != null}
						playing={play.isPending}
						onPlay={(pairing) => play.mutate({ pairing })}
					/>
				</div>
				{hasBracket && (
					<section className="flex w-full min-w-0 flex-col gap-3.5 rounded-xl border bg-card px-5 pt-4 pb-5 shadow-xs lg:flex-[2]">
						<div className="flex items-baseline justify-between">
							<h2 className="text-base font-semibold">Pavouk</h2>
							{tournament.format === "group_knockout" &&
								!tournament.bracketStarted && (
									<span className="text-xs text-muted-foreground">
										podle průběžného pořadí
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
				Načítám turnaj…
			</p>
		)
	}
	if (tournament.isError) {
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<h1 className="text-lg font-semibold">{tournament.error.message}</h1>
				<Link to="/turnaje" className="text-sm underline">
					Všechny turnaje
				</Link>
			</div>
		)
	}
	return <TournamentLoaded detail={tournament.data} />
}
