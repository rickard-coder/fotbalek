import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CopyField } from "@/components/copy-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { api, failure } from "@/lib/api"
import { useInviteLink } from "./use-open-invites"

export const InviteColleagueCard = () => {
	const queryClient = useQueryClient()
	const create = useMutation({
		mutationFn: async () => {
			const response = await api.api.invites.$post()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invites"] }),
		onError: (error) => toast.error(error.message),
	})
	const link = useInviteLink(create.data)

	return (
		<Card>
			<CardHeader>
				<CardTitle>Invite a colleague</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{link && (
					<>
						<CopyField label="Invite link" value={link} />
						<p className="text-xs text-muted-foreground">
							Works once, for 7 days.
						</p>
					</>
				)}
				<Button
					variant="outline"
					disabled={create.isPending}
					onClick={() => create.mutate()}
				>
					{link ? "Create another link" : "Create invite link"}
				</Button>
			</CardContent>
		</Card>
	)
}
