import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"
import type { LiveMatch, TournamentDetail } from "@/lib/api-types"

type Upcoming = TournamentDetail["schedule"]["upcoming"][number]
type PlayPairingParams = {
	tournament: TournamentDetail["tournament"]
	entrants: TournamentDetail["entrants"]
}
type IsPairingParams = { running: LiveMatch; pairing: Upcoming }

const isPairing = ({ running, pairing }: IsPairingParams) =>
	[pairing.blue, pairing.orange].every(({ entrantId }) =>
		[running.blueEntrantId, running.orangeEntrantId].includes(entrantId),
	)

export const usePlayPairing = ({ tournament, entrants }: PlayPairingParams) => {
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const [asking, setAsking] = useState(false)
	const playersOf = (entrantId: string) =>
		entrants.find(({ id }) => id === entrantId)?.players.map(({ id }) => id) ??
		[]

	const start = useMutation({
		mutationFn: async (pairing: Upcoming) => {
			const response = await api.api.live.$post({
				json: {
					mode: tournament.mode,
					blue: playersOf(pairing.blue.entrantId),
					orange: playersOf(pairing.orange.entrantId),
					tournamentId: tournament.id,
					blueEntrantId: pairing.blue.entrantId,
					orangeEntrantId: pairing.orange.entrantId,
				},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (match) => {
			await queryClient.invalidateQueries()
			await navigate({ to: "/zapas/zivy/$id", params: { id: match.id } })
		},
		onError: (error) => {
			toast.error(error.message)
			return queryClient.invalidateQueries({
				queryKey: ["tournament", tournament.id],
			})
		},
	})

	// There is one table, so a match that is on would be paused. Looked up on the
	// tap: it may have started since the page loaded.
	const look = useMutation({
		mutationFn: async (_: Upcoming) => {
			const response = await api.api.live.$get()
			if (!response.ok) throw await failure(response)
			return (await response.json()).running
		},
		onSuccess: (running, pairing) => {
			if (running && !isPairing({ running, pairing })) setAsking(true)
			else start.mutate(pairing)
		},
		onError: (error) => toast.error(error.message),
	})

	return {
		play: (pairing: Upcoming) => look.mutate(pairing),
		playing: look.isPending || start.isPending,
		asking,
		setAsking,
		running: look.data ?? null,
		confirm: () => look.variables && start.mutate(look.variables),
	}
}
