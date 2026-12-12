import { useQuery } from "@tanstack/react-query"
import { useParams, useRouter } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { PlayerAvatar } from "@/components/player-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { api, failure } from "@/lib/api"
import { formatPercent, formatScore } from "@/lib/format"
import { plural } from "@/lib/plural"
import { EloChart } from "./elo-chart"
import { LengthStats } from "./length-stats"
import { PositionStats } from "./position-stats"
import { ProfileRelations } from "./profile-relations"
import { RecentMatches } from "./recent-matches"
import { winStreakLabel } from "./win-streak"

type StatTileProps = { label: string; value: string }

const StatTile = ({ label, value }: StatTileProps) => (
	<div className="flex flex-col gap-0.5 rounded-xl border px-3 py-2.5">
		<span className="text-xs text-muted-foreground">{label}</span>
		<span className="font-mono text-xl font-semibold whitespace-nowrap">
			{value}
		</span>
	</div>
)

export const ProfilePage = () => {
	const { id } = useParams({ from: "/hraci/$id" })
	const router = useRouter()
	const profile = useQuery({
		queryKey: ["profile", id],
		queryFn: async () => {
			const response = await api.api.players[":id"].profile.$get({
				param: { id },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})
	const data = profile.data
	const streak = data ? winStreakLabel(data.streak) : null

	return (
		<>
			<div className="-ml-3 flex items-center gap-1">
				<Button
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Zpět na přehled"
					onClick={() => router.history.back()}
				>
					<ChevronLeft className="size-5" />
				</Button>
				<span className="text-base font-semibold">Profil hráče</span>
			</div>
			{profile.isError && (
				<p className="text-sm text-destructive">{profile.error.message}</p>
			)}
			{data && (
				<>
					<div className="flex items-center gap-3.5">
						<PlayerAvatar
							initials={data.initials}
							className="size-[60px] [&_span]:text-lg"
						/>
						<div className="flex flex-col gap-1">
							<h1 className="text-xl font-semibold tracking-tight">
								{data.name}
							</h1>
							<div className="flex flex-wrap items-center gap-1.5">
								{data.rank !== null && <Badge>{data.rank}. místo</Badge>}
								{streak && <Badge variant="outline">{streak}</Badge>}
							</div>
						</div>
					</div>
					<div className="grid grid-cols-3 gap-2">
						<StatTile label="Zápasy" value={String(data.played)} />
						<StatTile label="Výhry" value={formatPercent(data.winRate)} />
						<StatTile
							label="Góly"
							value={formatScore(data.goalsFor, data.goalsAgainst)}
						/>
					</div>
					{data.handicap && (
						<p className="text-[13px] text-muted-foreground">
							Zápasy 2 na 1 (mimo žebříček): {data.handicap.won}{" "}
							{plural({
								count: data.handicap.won,
								one: "výhra",
								few: "výhry",
								many: "výher",
							})}
							, {data.handicap.lost}{" "}
							{plural({
								count: data.handicap.lost,
								one: "prohra",
								few: "prohry",
								many: "proher",
							})}
						</p>
					)}
					<section className="rounded-xl border px-4 py-3.5 shadow-xs">
						<div className="mb-2 flex items-baseline justify-between">
							<h2 className="text-[15px] font-semibold">Vývoj ELO</h2>
							{data.eloHistory.length > 0 && (
								<span className="text-xs text-muted-foreground">
									posledních {data.eloHistory.length}{" "}
									{plural({
										count: data.eloHistory.length,
										one: "zápas",
										few: "zápasy",
										many: "zápasů",
									})}
								</span>
							)}
						</div>
						{data.eloHistory.length > 0 ? (
							<EloChart history={data.eloHistory} played={data.played} />
						) : (
							<p className="py-6 text-center text-sm text-muted-foreground">
								{data.handicap
									? "Zatím žádný zápas do žebříčku."
									: "Zatím žádný odehraný zápas."}
							</p>
						)}
					</section>
					<ProfileRelations
						bestTeammate={data.bestTeammate}
						toughestOpponent={data.toughestOpponent}
					/>
					<PositionStats positions={data.positions} />
					<RecentMatches playerId={data.playerId} matches={data.recent} />
					<LengthStats
						avgDurationMs={data.avgDurationMs}
						shortestMs={data.shortestMs}
						longestMs={data.longestMs}
					/>
				</>
			)}
		</>
	)
}
