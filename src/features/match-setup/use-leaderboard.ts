import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"
import type { Mode } from "@/lib/modes"

// The Žebříček page's own query: the same key, so both read one cache.
export const useLeaderboard = (mode: Mode) =>
	useQuery({
		queryKey: ["leaderboard", mode],
		queryFn: async () => {
			const response = await api.api.leaderboard.$get({ query: { mode } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})
