import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { api, failure } from "@/lib/api"
import type { TournamentDetail } from "@/lib/api-types"

type Upcoming = TournamentDetail["schedule"]["upcoming"][number]
type PlayPairingParams = {
	tournament: TournamentDetail["tournament"]
	entrants: TournamentDetail["entrants"]
}
type PlayParams = { pairing: Upcoming }

export const usePlayPairing = ({ tournament, entrants }: PlayPairingParams) => {
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const playersOf = (entrantId: string) =>
		entrants.find(({ id }) => id === entrantId)?.players.map(({ id }) => id) ??
		[]

	return useMutation({
		mutationFn: async ({ pairing }: PlayParams) => {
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
		onError: (error) => toast.error(error.message),
	})
}
