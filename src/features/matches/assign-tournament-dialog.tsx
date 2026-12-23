import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { api, failure } from "@/lib/api"
import type { MatchItem } from "@/lib/api-types"
import { modeLabel } from "@/lib/modes"
import { useTournaments } from "./use-tournaments"

type AssignTournamentDialogProps = {
	match: MatchItem
	open: boolean
	onOpenChange: (open: boolean) => void
}

export const AssignTournamentDialog = ({
	match,
	open,
	onOpenChange,
}: AssignTournamentDialogProps) => {
	const queryClient = useQueryClient()
	const tournaments = useTournaments()
	const [tournamentId, setTournamentId] = useState(match.tournamentId ?? "")

	const assign = useMutation({
		mutationFn: async () => {
			const response = await api.api.matches[":id"].$patch({
				param: { id: match.id },
				json: { tournamentId, version: match.version },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries()
			toast.success("Match added to the tournament.")
			onOpenChange(false)
		},
		onError: (error) => toast.error(error.message),
	})

	const offered = (tournaments.data ?? []).filter(
		(listed) =>
			listed.id === match.tournamentId ||
			(!listed.finished && listed.mode === match.mode),
	)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent aria-describedby={undefined}>
				<DialogHeader>
					<DialogTitle>Add to tournament</DialogTitle>
				</DialogHeader>
				<Select value={tournamentId} onValueChange={setTournamentId}>
					<SelectTrigger className="w-full" aria-label="Tournament">
						<SelectValue placeholder="Pick a tournament" />
					</SelectTrigger>
					<SelectContent>
						{offered.map((listed) => (
							<SelectItem key={listed.id} value={listed.id}>
								{listed.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{tournaments.data && offered.length === 0 && (
					<p className="text-sm text-muted-foreground">
						No {modeLabel(match.mode)} tournament is running.
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button
						disabled={
							tournamentId === "" ||
							tournamentId === match.tournamentId ||
							assign.isPending
						}
						onClick={() => assign.mutate()}
					>
						Add
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
