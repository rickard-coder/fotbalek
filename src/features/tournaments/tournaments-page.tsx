import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useTournaments } from "@/features/matches/use-tournaments"
import { useMe } from "@/lib/use-me"
import { formatLabel } from "./tournament-formats"

export const TournamentsPage = () => {
	const me = useMe()
	const tournaments = useTournaments()

	return (
		<>
			<div className="flex items-center justify-between gap-2">
				<h1 className="text-lg font-semibold">Turnaje</h1>
				{me.data && (
					<Button variant="outline" asChild>
						<Link to="/turnaje/novy">
							<Plus />
							Nový turnaj
						</Link>
					</Button>
				)}
			</div>
			{tournaments.isError && (
				<p role="alert" className="text-sm text-destructive">
					{tournaments.error.message}
				</p>
			)}
			{tournaments.isSuccess && tournaments.data.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					Zatím žádný turnaj.
				</p>
			)}
			<ul className="flex flex-col gap-2">
				{(tournaments.data ?? []).map((listed) => (
					<li key={listed.id}>
						<Link
							to="/turnaje/$id"
							params={{ id: listed.id }}
							className="flex flex-col gap-1.5 rounded-xl border bg-card px-4 py-3 shadow-xs hover:bg-accent"
						>
							<span className="font-medium">{listed.name}</span>
							<span className="flex flex-wrap gap-1.5">
								<Badge className="rounded-md">
									{formatLabel(listed.format)}
								</Badge>
								<Badge variant="outline" className="rounded-md">
									{listed.mode === "2v2" ? "2 na 2" : "1 na 1"}
								</Badge>
								<Badge variant="outline" className="rounded-md">
									{listed.entrants} {listed.mode === "2v2" ? "dvojic" : "hráčů"}
								</Badge>
								{listed.finished && (
									<Badge variant="secondary" className="rounded-md">
										Dokončen
									</Badge>
								)}
							</span>
						</Link>
					</li>
				))}
			</ul>
		</>
	)
}
