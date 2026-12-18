import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { InferResponseType } from "hono/client"
import { api, failure } from "@/lib/api"
import type { Mode } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"

export type MonthData = InferResponseType<
	typeof api.api.leaderboard.month.$get,
	200
>
export type MonthRow = MonthData["rows"][number]

type UseMonthLeaderboardParams = {
	league: Mode
	// When the viewer's month began, in ms.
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
