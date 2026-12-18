import type { PlayerProfile } from "@/lib/api-types"
import { formatClock } from "@/lib/format"
import { cn } from "@/lib/utils"

type LengthStatsProps = Pick<
	PlayerProfile,
	"avgDurationMs" | "shortestMs" | "longestMs"
> & { className?: string }

export const LengthStats = ({
	avgDurationMs,
	shortestMs,
	longestMs,
	className,
}: LengthStatsProps) => {
	if (avgDurationMs === null || shortestMs === null || longestMs === null) {
		return null
	}

	const stats = [
		{ label: "Průměr", value: avgDurationMs },
		{ label: "Nejkratší", value: shortestMs },
		{ label: "Nejdelší", value: longestMs },
	]

	return (
		<section className={cn("flex flex-col", className)}>
			<h2 className="mb-1.5 text-[15px] font-semibold">Délka zápasů</h2>
			<div className="grid grid-cols-3 gap-2">
				{stats.map(({ label, value }) => (
					<div
						key={label}
						className="flex flex-col gap-0.5 rounded-xl border px-3 py-2.5"
					>
						<span className="text-xs text-muted-foreground">{label}</span>
						<span className="font-mono text-xl font-semibold">
							{formatClock(value)}
						</span>
					</div>
				))}
			</div>
		</section>
	)
}
