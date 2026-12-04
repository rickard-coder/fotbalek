import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

export const useTournaments = () =>
	useQuery({
		queryKey: ["tournaments"],
		queryFn: async () => {
			const response = await api.api.tournaments.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})
