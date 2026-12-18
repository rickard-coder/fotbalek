import { useLeaderboard } from "@/features/leaderboard/use-leaderboard"
import { type Mode, modeLabel } from "@/lib/modes"
import { cn } from "@/lib/utils"
import { idsOf, type Slots } from "./slots"
import { teamChances } from "./win-chance"

type ChanceStripProps = { blue: number; className?: string }

// Blue's share from the left, orange's the rest.
export const ChanceStrip = ({ blue, className }: ChanceStripProps) => (
	<span className={cn("flex gap-0.5", className)}>
		<span
			className="rounded-l-full bg-team-blue"
			style={{ width: `${blue}%` }}
		/>
		<span className="flex-1 rounded-r-full bg-team-orange" />
	</span>
)

type WinChanceBarProps = { mode: Mode; blue: Slots; orange: Slots }

// Shown once every slot is filled, from the ratings in the chosen mode's league.
export const WinChanceBar = ({ mode, blue, orange }: WinChanceBarProps) => {
	// Asked for before the lineup is complete, so the bar is there as soon as it is.
	const leaderboard = useLeaderboard({ mode })
	const complete = [...blue, ...orange].every((seat) => seat !== null)
	if (!complete || !leaderboard.data) return null

	const chances = teamChances({
		ratings: leaderboard.data.rows,
		blue: idsOf(blue),
		orange: idsOf(orange),
	})
	const league = modeLabel(mode)

	return (
		<div
			role="img"
			aria-label={`Šance na výhru podle ELO v lize ${league}: Modří ${chances.blue} %, Oranžoví ${chances.orange} %`}
			className="flex flex-col gap-1.5 tabular-nums"
		>
			<div className="flex items-baseline justify-between gap-2 text-[13px]">
				<span className="inline-flex gap-1">
					<span className="text-muted-foreground">Modří</span>
					<span className="font-semibold text-team-blue">{chances.blue} %</span>
				</span>
				<span className="inline-flex gap-1">
					<span className="font-semibold text-team-orange">
						{chances.orange} %
					</span>
					<span className="text-muted-foreground">Oranžoví</span>
				</span>
			</div>
			<ChanceStrip blue={chances.blue} className="h-1.5" />
			<span className="text-center text-xs text-muted-foreground">
				podle ELO · {league}
			</span>
		</div>
	)
}
