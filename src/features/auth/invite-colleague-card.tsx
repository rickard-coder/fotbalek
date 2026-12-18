import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { api, failure } from "@/lib/api"
import { copyText } from "@/lib/copy-text"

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

	return (
		<Card>
			<CardHeader>
				<CardTitle>Pozvat kolegu</CardTitle>
				<CardDescription>
					Odkaz jde použít jednou a platí 7 dní.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{create.data ? (
					<div className="flex gap-2">
						<Input
							readOnly
							aria-label="Odkaz pozvánky"
							value={create.data.url}
							onFocus={(event) => event.target.select()}
						/>
						<Button
							variant="outline"
							size="icon"
							aria-label="Zkopírovat odkaz"
							onClick={() => copyText(create.data.url)}
						>
							<Copy />
						</Button>
					</div>
				) : (
					<Button
						variant="outline"
						disabled={create.isPending}
						onClick={() => create.mutate()}
					>
						Vytvořit odkaz
					</Button>
				)}
			</CardContent>
		</Card>
	)
}
