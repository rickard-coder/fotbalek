import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"
import type { Mode } from "@/lib/modes"
import { SLOW_POLL_MS } from "@/lib/polling"

type UseLeaderboardParams = {
	mode: Mode
	// Leaderboard: the last league stays on screen until the picked one loads, and
	// new results come in on their own.
	watch?: boolean
}

export const fetchLeaderboard = async (mode: Mode) => {
	const response = await api.api.leaderboard.$get({ query: { mode } })
	if (!response.ok) throw await failure(response)
	return response.json()
}

// One league's table, cached by mode for Leaderboard and New match.
export const useLeaderboard = ({ mode, watch = false }: UseLeaderboardParams) =>
	useQuery({
		queryKey: ["leaderboard", mode],
		queryFn: () => fetchLeaderboard(mode),
		placeholderData: watch ? keepPreviousData : undefined,
		refetchInterval: watch ? SLOW_POLL_MS : false,
	})
