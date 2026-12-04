import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"
import { useUndoChange } from "@/lib/use-undo-change"

type UseDeleteMatchParams = { onDeleted?: () => void }

export const useDeleteMatch = ({ onDeleted }: UseDeleteMatchParams = {}) => {
	const queryClient = useQueryClient()
	const undo = useUndoChange()

	return useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.matches[":id"].$delete({ param: { id } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ changeId }) => {
			await queryClient.invalidateQueries()
			onDeleted?.()
			toast("Zápas smazán.", {
				action: { label: "Vrátit", onClick: () => undo.mutate(changeId) },
			})
		},
		onError: (error) => toast.error(error.message),
	})
}
