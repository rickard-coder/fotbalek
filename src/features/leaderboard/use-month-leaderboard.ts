import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"
import type { Mode } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"

type UseMonthLeaderboardParams = {
	league: Mode
	// When this month began in Prague, in ms.
	since: number
	enabled: boolean
}

export const useMonthLeaderboard = ({
	league,
	since,
	enabled,
}: UseMonthLeaderboardParams) =>
	useQuery({
		queryKey: ["leaderboard-month", league, since],
		enabled,
		// The previous league stays on screen until the picked one loads.
		placeholderData: keepPreviousData,
		queryFn: async () => {
			const response = await api.api.leaderboard.month.$get({
				query: { mode: league, since: String(since) },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})
