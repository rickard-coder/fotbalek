import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

export const useMe = () =>
	useQuery({
		queryKey: ["me"],
		queryFn: async () => {
			const response = await api.api.me.$get()
			if (!response.ok) throw await failure(response)
			return (await response.json()).user
		},
	})
