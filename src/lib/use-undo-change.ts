import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"

export const useUndoChange = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (changeId: string) => {
			const response = await api.api.history[":id"].undo.$post({
				param: { id: changeId },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (undone) => {
			await queryClient.invalidateQueries()
			toast.success(undone.summary)
		},
		onError: (error) => toast.error(error.message),
	})
}
