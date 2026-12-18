import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { Card } from "@/components/ui/card"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { api, failure } from "@/lib/api"
import { useLeague } from "@/lib/league"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"
import {
	EloHistoryChart,
	type EloSeries,
	type EloSeriesPoint,
	SERIES_COLORS,
} from "./elo-history-chart"

const ALL_PLAYERS = "all"

export const EloHistoryPage = () => {
	const [selected, setSelected] = useState(ALL_PLAYERS)
	const [league, setLeague] = useLeague()
	const history = useQuery({
		queryKey: ["elo-history", league],
		// The previous league stays on screen until the picked one loads.
		placeholderData: keepPreviousData,
		queryFn: async () => {
			const response = await api.api["elo-history"].$get({
				query: { mode: league },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})
	const data = history.data
	const pointsByPlayer = new Map<string, EloSeriesPoint[]>()
	for (const point of data?.points ?? []) {
		const points = pointsByPlayer.get(point.playerId) ?? []
		points.push(point)
		pointsByPlayer.set(point.playerId, points)
	}
	const series: EloSeries[] = (data?.players ?? []).map((player, index) => ({
		...player,
		color: SERIES_COLORS[index % SERIES_COLORS.length]!,
		points: pointsByPlayer.get(player.playerId) ?? [],
	}))
	const active = series.some((line) => line.playerId === selected)
		? selected
		: ALL_PLAYERS
	const shown =
		active === ALL_PLAYERS
			? series
			: series.filter((line) => line.playerId === active)
	const hasPoints = (data?.points.length ?? 0) > 0

	return (
		<Card className="gap-0 overflow-hidden py-0 shadow-xs">
			<div className="flex flex-col gap-2.5 px-4 pt-3.5 pb-3">
				<div className="flex items-center justify-between gap-3">
					<h1 className="text-[15px] font-semibold tracking-tight">
						ELO v čase
					</h1>
					<Link
						to="/elo/pozice"
						className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-medium"
					>
						Podle pozice
						<ChevronRight className="size-3.5" aria-hidden="true" />
					</Link>
				</div>
				<ModeToggle
					label="Liga"
					modes={MATCH_MODES}
					value={league}
					onChange={setLeague}
				/>
				{series.length > 0 && (
					<Select value={active} onValueChange={setSelected}>
						<SelectTrigger
							size="sm"
							className="w-full"
							aria-label="Vybrat hráče"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={ALL_PLAYERS}>Všichni hráči</SelectItem>
							{series.map((line) => (
								<SelectItem key={line.playerId} value={line.playerId}>
									{line.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</div>
			{history.isError && (
				<p className="px-4 pb-4 text-sm text-destructive">
					{history.error.message}
				</p>
			)}
			{data && !hasPoints && (
				<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
					Zatím žádný zápas {modeLabel(league)}.
				</p>
			)}
			{hasPoints && (
				<div className="border-t px-4 py-3">
					<EloHistoryChart series={shown} />
				</div>
			)}
		</Card>
	)
}
