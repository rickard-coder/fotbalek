import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"
import { rememberMode } from "./last-mode"
import type { Mode } from "./slots"

type StartLiveParams = {
	mode: Mode
	blue: string[]
	orange: string[]
}

export const useStartLive = () => {
	const navigate = useNavigate()
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (params: StartLiveParams) => {
			const response = await api.api.live.$post({ json: params })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (match, params) => {
			rememberMode(params.mode)
			// The win chance must come from ratings that include the last match.
			queryClient.removeQueries({ queryKey: ["leaderboard"] })
			await queryClient.invalidateQueries({ queryKey: ["live"], exact: true })
			await navigate({ to: "/zapas/zivy/$id", params: { id: match.id } })
		},
		onError: (error) => toast.error(error.message),
	})
}
