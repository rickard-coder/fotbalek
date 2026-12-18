import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { TournamentDetail } from "@/lib/api-types"
import { cn } from "@/lib/utils"

type Schedule = TournamentDetail["schedule"]
type Upcoming = Schedule["upcoming"][number]

type ScheduleListsProps = {
	schedule: Schedule
	canPlay: boolean
	playing: boolean
	onPlay: (pairing: Upcoming) => void
}

const VISIBLE = 5

export const ScheduleLists = ({
	schedule,
	canPlay,
	playing,
	onPlay,
}: ScheduleListsProps) => {
	const [showAll, setShowAll] = useState(false)
	const upcoming = showAll
		? schedule.upcoming
		: schedule.upcoming.slice(0, VISIBLE)
	const hidden = schedule.upcoming.length - upcoming.length

	return (
		<section className="grid gap-x-8 gap-y-4 rounded-xl border bg-card px-5 py-4 shadow-xs sm:grid-cols-2">
			<div className="flex min-w-0 flex-col">
				<h2 className="mb-1.5 text-base font-semibold">Zbývá hrát</h2>
				{schedule.upcoming.length === 0 && (
					<p className="text-sm text-muted-foreground">Nic nezbývá.</p>
				)}
				{upcoming.map((pairing) => (
					<div
						key={`${pairing.blue.entrantId}-${pairing.orange.entrantId}`}
						className="flex min-h-11 items-center justify-between gap-2 border-t border-muted py-1.5"
					>
						<span className="min-w-0 break-words">
							{pairing.blue.label}{" "}
							<span className="text-muted-foreground">vs</span>{" "}
							{pairing.orange.label}
						</span>
						{pairing.inProgress ? (
							<span className="shrink-0 text-[13px] font-medium text-muted-foreground">
								Probíhá
							</span>
						) : (
							canPlay && (
								<Button
									variant="outline"
									size="sm"
									disabled={playing}
									onClick={() => onPlay(pairing)}
								>
									Hrát
								</Button>
							)
						)}
					</div>
				))}
				{hidden > 0 && (
					<Button
						variant="ghost"
						size="sm"
						className="self-start"
						onClick={() => setShowAll(true)}
					>
						a další {hidden}
					</Button>
				)}
			</div>
			<div className="flex min-w-0 flex-col">
				<h2 className="mb-1.5 text-base font-semibold">Odehrané</h2>
				{schedule.played.length === 0 && (
					<p className="text-sm text-muted-foreground">Zatím nic.</p>
				)}
				{schedule.played.toReversed().map((played) => (
					<div
						key={played.matchId}
						className="flex min-h-11 items-center justify-between gap-2 border-t border-muted py-1.5"
					>
						<span
							className={cn(
								"min-w-0 flex-1 break-words",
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
								"min-w-0 flex-1 break-words text-right",
								played.scoreOrange > played.scoreBlue && "font-semibold",
							)}
						>
							{played.orange.label}
						</span>
					</div>
				))}
			</div>
		</section>
	)
}
