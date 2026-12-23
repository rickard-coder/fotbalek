import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { ApiError, api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { useUndoChange } from "@/lib/use-undo-change"
import { newestLive } from "./newest-live"

type UseLiveActionsParams = { id: string }

export const useLiveActions = ({ id }: UseLiveActionsParams) => {
	const queryClient = useQueryClient()
	const navigate = useNavigate()
	const undo = useUndoChange()
	const param = { id }

	const hold = () =>
		queryClient.cancelQueries({ queryKey: ["live", id], exact: true })

	const settle = async (match: LiveMatch) => {
		await hold()
		const before = queryClient.getQueryData<LiveMatch>(["live", id])
		queryClient.setQueryData<LiveMatch>(["live", id], (cached) =>
			newestLive({ cached, incoming: match }),
		)
		await queryClient.invalidateQueries({ queryKey: ["live"], exact: true })
		// Finishing records the match; taking the winning goal back un-records it.
		if (match.status === "finished" || before?.status === "finished") {
			await queryClient.invalidateQueries({
				predicate: (query) => query.queryKey[0] !== "live",
			})
		}
	}

	// The score on this screen, so that a tap meant for another one is refused.
	const seen = () => {
		const match = queryClient.getQueryData<LiveMatch>(["live", id])
		return (
			match && { scoreBlue: match.scoreBlue, scoreOrange: match.scoreOrange }
		)
	}

	const refuse = async (error: Error) => {
		toast.error(error.message)
		if (error instanceof ApiError && error.status === 409) {
			await queryClient.invalidateQueries({ queryKey: ["live", id] })
		}
	}

	const goal = useMutation({
		mutationFn: async (side: "blue" | "orange") => {
			const response = await api.api.live[":id"].goal.$post({
				param,
				json: { side, seen: seen() },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	// In play this takes off the last goal; it never reopens a finished match.
	const undoGoal = useMutation({
		mutationFn: async () => {
			const response = await api.api.live[":id"]["undo-goal"].$post({
				param,
				json: { seen: seen() },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	// Takes back the winning goal of a match that just finished, and nothing else.
	const reopen = useMutation({
		mutationFn: async () => {
			const response = await api.api.live[":id"]["undo-goal"].$post({
				param,
				json: { reopen: true },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	const removeGoal = useMutation({
		mutationFn: async (side: "blue" | "orange") => {
			const response = await api.api.live[":id"]["remove-goal"].$post({
				param,
				json: { side, seen: seen() },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	const swapRoles = useMutation({
		mutationFn: async (side: "blue" | "orange") => {
			const response = await api.api.live[":id"]["swap-roles"].$post({
				param,
				json: { side },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	const resume = useMutation({
		mutationFn: async () => {
			const response = await api.api.live[":id"].resume.$post({ param })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: settle,
		onError: refuse,
	})

	const pause = useMutation({
		mutationFn: async () => {
			const response = await api.api.live[":id"].pause.$post({ param })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onMutate: hold,
		onSuccess: async (match) => {
			await settle(match)
			await navigate({ to: "/" })
		},
		onError: refuse,
	})

	const cancel = useMutation({
		mutationFn: async () => {
			const response = await api.api.live[":id"].cancel.$post({ param })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ changeId }) => {
			const tournament = queryClient.getQueryData<LiveMatch>([
				"live",
				id,
			])?.tournament
			await (tournament
				? navigate({ to: "/turnaje/$id", params: { id: tournament.id } })
				: navigate({ to: "/" }))
			await queryClient.invalidateQueries()
			toast("Match canceled.", {
				action: { label: "Undo", onClick: () => undo.mutate(changeId) },
			})
		},
		onError: refuse,
	})

	return {
		goal,
		undoGoal,
		reopen,
		removeGoal,
		swapRoles,
		resume,
		pause,
		cancel,
	}
}
