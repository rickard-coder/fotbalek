import { useQuery } from "@tanstack/react-query"
import { Card } from "@/components/ui/card"
import { api, failure } from "@/lib/api"
import { SLOW_POLL_MS } from "@/lib/polling"
import { LeaderboardList } from "./leaderboard-list"

export const LeaderboardPage = () => {
	const leaderboard = useQuery({
		queryKey: ["leaderboard"],
		queryFn: async () => {
			const response = await api.api.leaderboard.$get({
				query: { mode: "2v2" },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})

	return (
		<Card className="gap-0 overflow-hidden py-0 shadow-xs">
			<div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
				<h1 className="text-[15px] font-semibold tracking-tight">Žebříček</h1>
				<span className="text-xs text-muted-foreground">podle ELO</span>
			</div>
			{leaderboard.isError && (
				<p className="px-4 pb-4 text-sm text-destructive">
					{leaderboard.error.message}
				</p>
			)}
			{leaderboard.data?.rows.length === 0 && (
				<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
					Zatím nikdo neodehrál zápas.
				</p>
			)}
			{leaderboard.data && <LeaderboardList rows={leaderboard.data.rows} />}
		</Card>
	)
}
