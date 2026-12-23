import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

type UseLiveMatchesParams = { pollMs: number }

// The running match and the paused ones.
export const useLiveMatches = ({ pollMs }: UseLiveMatchesParams) =>
	useQuery({
		queryKey: ["live"],
		queryFn: async () => {
			const response = await api.api.live.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: pollMs,
	})
