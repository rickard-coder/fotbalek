import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Card } from "@/components/ui/card"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { api, failure } from "@/lib/api"
import { leagueCaption, useLeague } from "@/lib/league"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"
import { LeaderboardList } from "./leaderboard-list"

export const LeaderboardPage = () => {
	const [league, setLeague] = useLeague()
	const leaderboard = useQuery({
		queryKey: ["leaderboard", league],
		// The previous league stays on screen until the picked one loads.
		placeholderData: keepPreviousData,
		queryFn: async () => {
			const response = await api.api.leaderboard.$get({
				query: { mode: league },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})
	const data = leaderboard.data

	return (
		<Card className="gap-0 overflow-hidden py-0 shadow-xs">
			<div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
				<h1 className="text-[15px] font-semibold tracking-tight">Žebříček</h1>
				<span className="text-xs text-muted-foreground">podle ELO</span>
			</div>
			<div className="flex flex-col gap-2 px-4 pb-3">
				<ModeToggle
					label="Liga"
					modes={MATCH_MODES}
					value={league}
					onChange={setLeague}
				/>
				{data && (
					<span className="text-xs text-muted-foreground">
						{leagueCaption({ mode: league, matchCount: data.matchCount })}
					</span>
				)}
			</div>
			{leaderboard.isError && (
				<p className="px-4 pb-4 text-sm text-destructive">
					{leaderboard.error.message}
				</p>
			)}
			{data?.rows.length === 0 && (
				<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
					Zatím nikdo neodehrál zápas {modeLabel(league)}.
				</p>
			)}
			{data && <LeaderboardList rows={data.rows} />}
		</Card>
	)
}
