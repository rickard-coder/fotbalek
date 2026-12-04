import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

export const usePlayers = () =>
	useQuery({
		queryKey: ["players"],
		queryFn: async () => {
			const response = await api.api.players.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})
