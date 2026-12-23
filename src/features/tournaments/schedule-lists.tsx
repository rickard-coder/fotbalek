import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { TournamentDetail } from "@/lib/api-types"
import { cn } from "@/lib/utils"
import { slotNames } from "./bracket-rounds"

type Schedule = TournamentDetail["schedule"]
type Upcoming = Schedule["upcoming"][number]

type StartedLinkProps = { matchId: string; paused: boolean; opponents: string }

const StartedLink = ({ matchId, paused, opponents }: StartedLinkProps) => {
	const label = paused ? "Paused" : "In progress"
	return (
		<Link
			to="/zapas/zivy/$id"
			params={{ id: matchId }}
			aria-label={`${label}: ${opponents}`}
			className={cn(
				"-my-1.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[13px] font-medium",
				paused ? "text-muted-foreground" : "text-live-foreground",
			)}
		>
			{!paused && <span className="size-[7px] rounded-full bg-live" />}
			{label}
			<ChevronRight className="-ml-1 size-3.5" aria-hidden="true" />
		</Link>
	)
}

type RoundLabelProps = { name: string | null }

const RoundLabel = ({ name }: RoundLabelProps) =>
	name && <span className="text-xs text-muted-foreground">{name}</span>

type ScheduleListsProps = {
	schedule: Schedule
	bracket: TournamentDetail["bracket"]
	canPlay: boolean
	playing: boolean
	onPlay: (pairing: Upcoming) => void
}

const VISIBLE = 5

export const ScheduleLists = ({
	schedule,
	bracket,
	canPlay,
	playing,
	onPlay,
}: ScheduleListsProps) => {
	const [showAll, setShowAll] = useState(false)
	const upcoming = showAll
		? schedule.upcoming
		: schedule.upcoming.slice(0, VISIBLE)
	const hidden = schedule.upcoming.length - upcoming.length
	const roundOf = slotNames({ bracket })

	return (
		<section className="grid gap-x-8 gap-y-4 rounded-xl border bg-card px-5 py-4 shadow-xs sm:grid-cols-2">
			<div className="flex min-w-0 flex-col">
				<h2 className="mb-1.5 text-base font-semibold">To play</h2>
				{schedule.upcoming.length === 0 && (
					<p className="text-sm text-muted-foreground">Nothing left.</p>
				)}
				{upcoming.map((pairing) => {
					const opponents = `${pairing.blue.label} vs ${pairing.orange.label}`
					return (
						<div
							key={`${pairing.stage}-${pairing.blue.entrantId}-${pairing.orange.entrantId}`}
							className="flex min-h-11 items-center justify-between gap-2 border-t border-muted py-1.5"
						>
							<span className="flex min-w-0 flex-col">
								<RoundLabel name={roundOf(pairing)} />
								<span className="wrap-anywhere">
									{pairing.blue.label}{" "}
									<span className="text-muted-foreground">vs</span>{" "}
									{pairing.orange.label}
								</span>
							</span>
							{pairing.matchId !== null ? (
								<StartedLink
									matchId={pairing.matchId}
									paused={pairing.paused}
									opponents={opponents}
								/>
							) : (
								canPlay && (
									<Button
										variant="outline"
										size="sm"
										aria-label={`Play: ${opponents}`}
										disabled={playing}
										onClick={() => onPlay(pairing)}
									>
										Play
									</Button>
								)
							)}
						</div>
					)
				})}
				{hidden > 0 && (
					<Button
						variant="ghost"
						size="sm"
						className="self-start"
						onClick={() => setShowAll(true)}
					>
						{hidden} more
					</Button>
				)}
			</div>
			<div className="flex min-w-0 flex-col">
				<h2 className="mb-1.5 text-base font-semibold">Played</h2>
				{schedule.played.length === 0 && (
					<p className="text-sm text-muted-foreground">Nothing yet.</p>
				)}
				{schedule.played.toReversed().map((played) => (
					<div
						key={played.matchId}
						className="flex min-h-11 flex-col justify-center border-t border-muted py-1.5"
					>
						<RoundLabel name={roundOf(played)} />
						<span className="flex items-center justify-between gap-2">
							<span
								className={cn(
									"min-w-0 flex-1 wrap-anywhere",
									played.scoreBlue > played.scoreOrange && "font-semibold",
								)}
							>
								{played.blue.label}
							</span>
							<span className="shrink-0 font-mono font-semibold">
								{played.scoreBlue}:{played.scoreOrange}
							</span>
							<span
								className={cn(
									"min-w-0 flex-1 text-right wrap-anywhere",
									played.scoreOrange > played.scoreBlue && "font-semibold",
								)}
							>
								{played.orange.label}
							</span>
						</span>
					</div>
				))}
			</div>
		</section>
	)
}
