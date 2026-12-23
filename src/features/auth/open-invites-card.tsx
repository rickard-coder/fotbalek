import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { api, failure } from "@/lib/api"
import { inviteLines } from "./invite-lines"
import { useOpenInvites } from "./use-open-invites"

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

	const invites = useOpenInvites()

	const revoke = useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.invites[":id"].$delete({ param: { id } })
			if (!response.ok) throw await failure(response)
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["invites"] })
			toast.success("Invite canceled.")
		},
		onError: (error) => toast.error(error.message),
	})

	const list = invites.data ?? []
	if (hideWhenEmpty && list.length === 0 && !invites.isError) return null

	return (
		<Card>
			<CardHeader>
				<CardTitle>Open invites</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{invites.isError && (
					<p role="alert" className="text-sm text-destructive">
						{invites.error.message}
					</p>
				)}
				{invites.isSuccess && list.length === 0 && (
					<p className="text-sm text-muted-foreground">No open invites.</p>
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
									<span className="text-sm wrap-anywhere">{title}</span>
									<span className="text-xs text-muted-foreground wrap-anywhere">
										{detail}
									</span>
								</span>
								<Button
									variant="ghost"
									size="sm"
									className="text-destructive"
									aria-label={`Cancel: ${title}`}
									disabled={revoke.isPending}
									onClick={() => revoke.mutate(invite.id)}
								>
									Cancel
								</Button>
							</li>
						)
					})}
				</ul>
			</CardContent>
		</Card>
	)
}
