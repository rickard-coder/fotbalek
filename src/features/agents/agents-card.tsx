import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { CopyField } from "@/components/copy-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { api, failure } from "@/lib/api"
import { connectAddress } from "./connect-address"

const day = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "short",
	year: "numeric",
})

export const AgentsCard = () => {
	const queryClient = useQueryClient()
	const { url, command } = connectAddress(window.location.origin)

	const agents = useQuery({
		queryKey: ["agents"],
		queryFn: async () => {
			const response = await api.api.agents.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

	const disconnect = useMutation({
		mutationFn: async (id: string) => {
			const response = await api.api.agents[":id"].$delete({ param: { id } })
			if (!response.ok) throw await failure(response)
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["agents"] })
			toast.success("Agent disconnected.")
		},
		onError: (error) => toast.error(error.message),
	})

	return (
		<Card>
			<CardHeader>
				<CardTitle>Agents</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				<CopyField label="MCP address" value={url} />
				<div className="flex flex-col gap-1">
					<p className="text-xs text-muted-foreground">
						In Claude Code, run this and then sign in through /mcp:
					</p>
					<code className="rounded-md bg-muted px-3 py-2 text-xs select-all wrap-anywhere">
						{command}
					</code>
				</div>
				{agents.isError && (
					<p role="alert" className="text-sm text-destructive">
						{agents.error.message}
					</p>
				)}
				{agents.isSuccess && agents.data.length === 0 && (
					<p className="text-sm text-muted-foreground">No connected agents.</p>
				)}
				<ul>
					{agents.data?.map(({ id, name, connectedAt }) => (
						<li
							key={id}
							className="flex min-h-11 items-center justify-between gap-2 border-b border-muted py-1.5"
						>
							<span className="flex min-w-0 flex-col">
								<span className="truncate text-sm">{name}</span>
								<span className="truncate text-xs text-muted-foreground">
									Connected {day.format(new Date(connectedAt))}
								</span>
							</span>
							<Button
								variant="ghost"
								size="sm"
								className="text-destructive"
								aria-label={`Disconnect: ${name}`}
								disabled={disconnect.isPending}
								onClick={() => disconnect.mutate(id)}
							>
								Disconnect
							</Button>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	)
}
