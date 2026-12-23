import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"
import { useUndoChange } from "@/lib/use-undo-change"
import type { TournamentFormat } from "./tournament-formats"

type UseTournamentActionsParams = { id: string; version: number }
type UpdateParams = { name?: string; format?: TournamentFormat }
type AddEntrantParams = { players: string[] }
type RemoveEntrantParams = { entrantId: string }
type SetOrderParams = { entrantIds: string[] }

export const useTournamentActions = ({
	id,
	version,
}: UseTournamentActionsParams) => {
	const queryClient = useQueryClient()
	const navigate = useNavigate()
	const undo = useUndoChange()
	const param = { id }
	const settled = {
		onSuccess: () => queryClient.invalidateQueries(),
		onError: (error: Error) => {
			toast.error(error.message)
			return queryClient.invalidateQueries({ queryKey: ["tournament", id] })
		},
	}

	const update = useMutation({
		mutationFn: async (changes: UpdateParams) => {
			const response = await api.api.tournaments[":id"].$patch({
				param,
				json: { ...changes, version },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		...settled,
	})

	const addEntrant = useMutation({
		mutationFn: async ({ players }: AddEntrantParams) => {
			const response = await api.api.tournaments[":id"].entrants.$post({
				param,
				json: { players },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		...settled,
	})

	const removeEntrant = useMutation({
		mutationFn: async ({ entrantId }: RemoveEntrantParams) => {
			const response = await api.api.tournaments[":id"].entrants[
				":entrantId"
			].$delete({ param: { id, entrantId } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		...settled,
	})

	const setBracketOrder = useMutation({
		mutationFn: async ({ entrantIds }: SetOrderParams) => {
			const response = await api.api.tournaments[":id"]["bracket-order"].$put({
				param,
				json: { entrantIds },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		...settled,
	})

	const remove = useMutation({
		mutationFn: async () => {
			const response = await api.api.tournaments[":id"].$delete({ param })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ changeId }) => {
			// Leaving first, or the page would ask for the deleted tournament.
			await navigate({ to: "/turnaje" })
			await queryClient.invalidateQueries()
			toast("Tournament deleted.", {
				action: { label: "Undo", onClick: () => undo.mutate(changeId) },
			})
		},
		onError: (error) => toast.error(error.message),
	})

	return { update, addEntrant, removeEntrant, setBracketOrder, remove }
}
