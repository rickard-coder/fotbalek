import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { formatScore } from "@/lib/format"
import { useMe } from "@/lib/use-me"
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
			await queryClient.invalidateQueries({ queryKey: ["live"], exact: true })
			await navigate({ to: "/zapas/zivy/$id", params: { id: match.id } })
		},
		onError: (error) => toast.error(error.message),
	})

	if (matches.length === 0) return null

	return (
		<section className="flex flex-col">
			<h2 className="mb-1.5 text-[15px] font-semibold">Přerušené zápasy</h2>
			{matches.map((match) => (
				<div
					key={match.id}
					className="flex min-h-11 items-center gap-2.5 border-t py-1.5"
				>
					<span className="min-w-0 flex-1 truncate text-[13px]">
						{teamNames(match.blue)}
						<span className="px-1.5 font-mono font-semibold">
							{formatScore(match.scoreBlue, match.scoreOrange)}
						</span>
						{teamNames(match.orange)}
					</span>
					{me.data && (
						<Button
							variant="outline"
							size="sm"
							disabled={resume.isPending}
							onClick={() => resume.mutate(match.id)}
						>
							Pokračovat
						</Button>
					)}
				</div>
			))}
		</section>
	)
}
