import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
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
import { connectAddress } from "./connect-address"
import { errorText } from "./error-text"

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
			toast.success("Agent odpojen.")
		},
		onError: (error) => toast.error(errorText(error)),
	})

	return (
		<Card>
			<CardHeader>
				<CardTitle>Agenti</CardTitle>
				<CardDescription>
					Řekni agentovi, ať zapíše zápas. Přidej mu tuhle adresu a povol mu
					přístup, bude pracovat pod tvým jménem.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				<div className="flex gap-2">
					<Input
						readOnly
						aria-label="Adresa pro agenta"
						value={url}
						onFocus={(event) => event.target.select()}
					/>
					<Button
						variant="outline"
						size="icon"
						aria-label="Zkopírovat adresu pro agenta"
						onClick={() => copyText(url)}
					>
						<Copy />
					</Button>
				</div>
				<div className="flex flex-col gap-1">
					<p className="text-xs text-muted-foreground">
						V Claude Code spusť tohle a pak se přihlas přes /mcp:
					</p>
					<code className="rounded-md bg-muted px-3 py-2 text-xs select-all wrap-anywhere">
						{command}
					</code>
				</div>
				{agents.isError && (
					<p role="alert" className="text-sm text-destructive">
						{errorText(agents.error)}
					</p>
				)}
				{agents.isSuccess && agents.data.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Zatím žádný propojený agent.
					</p>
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
									Propojeno{" "}
									{new Date(connectedAt).toLocaleDateString("cs-CZ", {
										timeZone: "Europe/Prague",
									})}
								</span>
							</span>
							<Button
								variant="ghost"
								size="sm"
								className="text-destructive"
								aria-label={`Odpojit: ${name}`}
								disabled={disconnect.isPending}
								onClick={() => disconnect.mutate(id)}
							>
								Odpojit
							</Button>
						</li>
					))}
				</ul>
			</CardContent>
		</Card>
	)
}
