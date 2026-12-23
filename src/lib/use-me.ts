import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

export const useMe = () =>
	useQuery({
		queryKey: ["me"],
		// A page that shows the error mounts this again; asking on every mount would
		// go round in circles. "Try again" and coming back to the tab still ask.
		retryOnMount: false,
		queryFn: async () => {
			const response = await api.api.me.$get()
			if (!response.ok) throw await failure(response)
			return (await response.json()).user
		},
	})
