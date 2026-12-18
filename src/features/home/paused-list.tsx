import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { PositionedNames } from "@/components/positioned-names"
import { Button } from "@/components/ui/button"
import { CancelMatchDialog } from "@/features/live/cancel-match-dialog"
import { api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { formatScore } from "@/lib/format"
import { mayCancelLive } from "@/lib/permissions"
import { useMe } from "@/lib/use-me"
import { useUndoChange } from "@/lib/use-undo-change"
import { teamNames } from "./team-names"

type PausedListProps = { matches: LiveMatch[] }

export const PausedList = ({ matches }: PausedListProps) => {
	const me = useMe()
	const navigate = useNavigate()
	const queryClient = useQueryClient()

	const resume = useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.live[":id"].resume.$post({
				param: { id },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (match) => {
			// The live screen may still hold the paused copy; it must open running.
			queryClient.setQueryData<LiveMatch>(["live", match.id], match)
			await queryClient.invalidateQueries({ queryKey: ["live"], exact: true })
			await navigate({ to: "/zapas/zivy/$id", params: { id: match.id } })
		},
		onError: (error) => toast.error(error.message),
	})

	const undo = useUndoChange()
	const cancel = useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.live[":id"].cancel.$post({ param: { id } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ changeId }) => {
			await queryClient.invalidateQueries({ queryKey: ["live"], exact: true })
			toast("Zápas zrušen.", {
				action: { label: "Vrátit", onClick: () => undo.mutate(changeId) },
			})
		},
		onError: (error) => toast.error(error.message),
	})

	if (matches.length === 0) return null
	const nameOf = (match: LiveMatch) =>
		`${teamNames(match.blue)} vs ${teamNames(match.orange)}`

	return (
		<section className="flex flex-col">
			<h2 className="mb-1.5 text-[15px] font-semibold">Přerušené zápasy</h2>
			{matches.map((match) => (
				<div
					key={match.id}
					className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 border-t py-1.5"
				>
					<span className="min-w-0 flex-[1_1_14rem] text-[13px]">
						<PositionedNames seats={match.blue} />
						<span className="px-1.5 font-mono font-semibold">
							{formatScore(match.scoreBlue, match.scoreOrange)}
						</span>
						<PositionedNames seats={match.orange} />
					</span>
					{mayCancelLive({ viewer: me.data, match }) && (
						<div className="ml-auto flex items-center gap-2.5">
							<CancelMatchDialog
								compact
								label="Zrušit"
								ariaLabel={`Zrušit: ${nameOf(match)}`}
								disabled={cancel.isPending}
								onConfirm={() => cancel.mutate(match.id)}
							/>
							<Button
								variant="outline"
								size="sm"
								aria-label={`Pokračovat: ${nameOf(match)}`}
								disabled={resume.isPending}
								onClick={() => resume.mutate(match.id)}
							>
								Pokračovat
							</Button>
						</div>
					)}
				</div>
			))}
		</section>
	)
}
