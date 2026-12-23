import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { LoadError } from "@/components/load-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useTournaments } from "@/features/matches/use-tournaments"
import { modeLabel } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { entrantCount, formatLabel } from "./tournament-formats"
import { WinnerLine } from "./winner-line"

export const TournamentsPage = () => {
	const me = useMe()
	const tournaments = useTournaments()

	return (
		<>
			<div className="flex items-center justify-between gap-2">
				<h1 className="text-lg font-semibold">Tournaments</h1>
				{me.data && (
					<Button variant="outline" asChild>
						<Link to="/turnaje/novy">
							<Plus />
							New tournament
						</Link>
					</Button>
				)}
			</div>
			{tournaments.isError && (
				<LoadError error={tournaments.error} onRetry={tournaments.refetch} />
			)}
			{tournaments.isSuccess && tournaments.data.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					No tournaments yet.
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
							<span className="font-medium wrap-anywhere">{listed.name}</span>
							{listed.winner !== null && (
								<WinnerLine mode={listed.mode} winner={listed.winner} />
							)}
							<span className="flex flex-wrap gap-1.5">
								<Badge className="rounded-md">
									{formatLabel(listed.format)}
								</Badge>
								<Badge variant="outline" className="rounded-md">
									{modeLabel(listed.mode)}
								</Badge>
								<Badge variant="outline" className="rounded-md">
									{entrantCount({ mode: listed.mode, count: listed.entrants })}
								</Badge>
								{listed.finished && listed.winner === null && (
									<Badge variant="secondary" className="rounded-md">
										Finished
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
