import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api, failure } from "@/lib/api"
import { SLOW_POLL_MS } from "@/lib/polling"
import { NoPositionMatches, PositionEloList } from "./position-elo-list"

const POSITIONS = [
	{ value: "defense", label: "Obrana" },
	{ value: "attack", label: "Útok" },
] as const

export const PositionEloPage = () => {
	const ratings = useQuery({
		queryKey: ["elo-positions"],
		queryFn: async () => {
			const response = await api.api["elo-positions"].$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})
	const data = ratings.data
	const hasRows = (data?.defense.length ?? 0) + (data?.attack.length ?? 0) > 0

	return (
		<Card className="gap-0 overflow-hidden py-0 shadow-xs">
			<div className="flex flex-col gap-1 px-4 pt-3.5 pb-3">
				<div className="flex items-center justify-between gap-3">
					<h1 className="text-[15px] font-semibold tracking-tight">
						ELO podle pozice
					</h1>
					<Link
						to="/elo"
						className="inline-flex shrink-0 items-center gap-0.5 text-[13px] font-medium"
					>
						<ChevronLeft className="size-3.5" aria-hidden="true" />
						ELO v čase
					</Link>
				</div>
				<p className="text-xs text-muted-foreground">
					Počítá se jen ze zápasů 2 na 2 se zadanými pozicemi. Hlavní ELO se
					nemění.
				</p>
			</div>
			{ratings.isError && (
				<p className="px-4 pb-4 text-sm text-destructive">
					{ratings.error.message}
				</p>
			)}
			{data && !hasRows && <NoPositionMatches />}
			{data && hasRows && (
				<Tabs defaultValue={POSITIONS[0].value} className="gap-0">
					<div className="px-4 pb-3">
						<TabsList className="w-full">
							{POSITIONS.map(({ value, label }) => (
								<TabsTrigger key={value} value={value}>
									{label}
								</TabsTrigger>
							))}
						</TabsList>
					</div>
					{POSITIONS.map(({ value }) => (
						<TabsContent key={value} value={value}>
							<PositionEloList rows={data[value]} />
						</TabsContent>
					))}
				</Tabs>
			)}
		</Card>
	)
}
