import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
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
	const [tournamentId, setTournamentId] = useState("")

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
			toast.success("Zápas přiřazen k turnaji.")
			onOpenChange(false)
		},
		onError: (error) => toast.error(error.message),
	})

	const open_ = (tournaments.data ?? []).filter((listed) => !listed.finished)

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Přiřadit k turnaji</DialogTitle>
					<DialogDescription>
						Zápas se započítá do tabulky nebo pavouka vybraného turnaje.
					</DialogDescription>
				</DialogHeader>
				<Select value={tournamentId} onValueChange={setTournamentId}>
					<SelectTrigger className="w-full" aria-label="Turnaj">
						<SelectValue placeholder="Vyber turnaj" />
					</SelectTrigger>
					<SelectContent>
						{open_.map((listed) => (
							<SelectItem key={listed.id} value={listed.id}>
								{listed.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{tournaments.data && open_.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Teď neběží žádný turnaj.
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => onOpenChange(false)}>
						Zrušit
					</Button>
					<Button
						disabled={tournamentId === "" || assign.isPending}
						onClick={() => assign.mutate()}
					>
						Přiřadit
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
