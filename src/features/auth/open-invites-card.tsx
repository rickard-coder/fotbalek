import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { api, failure } from "@/lib/api"
import { inviteLines } from "./invite-lines"

type OpenInvitesCardProps = {
	// The admin sees everyone's invites, so each says who made it.
	showCreator: boolean
	hideWhenEmpty?: boolean
}

export const OpenInvitesCard = ({
	showCreator,
	hideWhenEmpty = false,
}: OpenInvitesCardProps) => {
	const queryClient = useQueryClient()

	const invites = useQuery({
		queryKey: ["invites"],
		queryFn: async () => {
			const response = await api.api.invites.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

	const revoke = useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.invites[":id"].$delete({ param: { id } })
			if (!response.ok) throw await failure(response)
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["invites"] })
			toast.success("Pozvánka zrušena.")
		},
		onError: (error) => toast.error(error.message),
	})

	const list = invites.data ?? []
	if (hideWhenEmpty && list.length === 0 && !invites.isError) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle>Otevřené pozvánky</CardTitle>
				<CardDescription>
					Odkazy, které ještě nikdo nepoužil. Zrušený odkaz už nepůjde použít.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{invites.isError && (
					<p role="alert" className="text-sm text-destructive">
						{invites.error.message}
					</p>
				)}
				{invites.isSuccess && list.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Žádná otevřená pozvánka.
					</p>
				)}
				<ul>
					{list.map((invite) => {
						const { title, detail } = inviteLines({ invite, showCreator })
						return (
							<li
								key={invite.id}
								className="flex min-h-11 items-center justify-between gap-2 border-b border-muted py-1.5"
							>
								<span className="flex min-w-0 flex-col">
									<span className="truncate text-sm">{title}</span>
									<span className="truncate text-xs text-muted-foreground">
										{detail}
									</span>
								</span>
								<Button
									variant="ghost"
									size="sm"
									className="text-destructive"
									aria-label={`Zrušit: ${title}`}
									disabled={revoke.isPending}
									onClick={() => revoke.mutate(invite.id)}
								>
									Zrušit
								</Button>
							</li>
						)
					})}
				</ul>
			</CardContent>
		</Card>
	)
}
