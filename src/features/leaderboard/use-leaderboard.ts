import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"
import type { Mode } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"

type UseLeaderboardParams = {
	mode: Mode
	// Žebříček: the last league stays on screen until the picked one loads, and
	// new results come in on their own.
	watch?: boolean
}

// One league's table, cached by mode for Žebříček and both win chances.
export const useLeaderboard = ({ mode, watch = false }: UseLeaderboardParams) =>
	useQuery({
		queryKey: ["leaderboard", mode],
		queryFn: async () => {
			const response = await api.api.leaderboard.$get({ query: { mode } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		placeholderData: watch ? keepPreviousData : undefined,
		refetchInterval: watch ? SLOW_POLL_MS : false,
	})
