import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"
import { SLOW_POLL_MS } from "@/lib/polling"

export const useTournament = (id: string) =>
	useQuery({
		queryKey: ["tournament", id],
		queryFn: async () => {
			const response = await api.api.tournaments[":id"].$get({ param: { id } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})
