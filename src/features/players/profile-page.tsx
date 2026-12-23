import { useQuery } from "@tanstack/react-query"
import { useCanGoBack, useParams, useRouter } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { PlayerAvatar } from "@/components/player-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { api, failure } from "@/lib/api"
import { formatPercent } from "@/lib/format"
import { useLeague } from "@/lib/league"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { cn } from "@/lib/utils"
import { EloChart } from "./elo-chart"
import { lastMatchesLabel } from "./last-matches"
import { leagueSummary } from "./league-summary"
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
	// False on a shared link, which has nothing of the app to go back to.
	const canGoBack = useCanGoBack()
	const [league, setLeague] = useLeague()
	const profile = useQuery({
		queryKey: ["profile", id, league],
		queryFn: async () => {
			const response = await api.api.players[":id"].profile.$get({
				param: { id },
				query: { mode: league },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		// Keep this player on screen while another league loads, never another player.
		placeholderData: (previous) =>
			previous?.playerId === id ? previous : undefined,
	})
	const data = profile.data
	const streak = data ? winStreakLabel(data.streak) : null
	// The shown numbers still belong to the previous league until the new one arrives.
	const loadingLeague = cn(
		"transition-opacity",
		profile.isPlaceholderData && "opacity-50",
	)

	return (
		<>
			<div className="-ml-3 flex items-center gap-1">
				<Button
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label="Back"
					onClick={() =>
						canGoBack
							? router.history.back()
							: router.navigate({ to: "/hraci" })
					}
				>
					<ChevronLeft className="size-5" />
				</Button>
				<span className="text-base font-semibold">Player</span>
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
						<div className="flex min-w-0 flex-col gap-1">
							<h1 className="text-xl font-semibold tracking-tight wrap-anywhere">
								{data.name}
							</h1>
							<div
								className={cn(
									"flex flex-wrap items-center gap-1.5",
									loadingLeague,
								)}
							>
								{data.rank !== null && (
									<Badge>
										#{data.rank} · {modeLabel(data.mode)}
									</Badge>
								)}
								{streak && <Badge variant="outline">{streak}</Badge>}
							</div>
						</div>
					</div>
					<ModeToggle
						label="League"
						modes={MATCH_MODES}
						value={league}
						onChange={setLeague}
					/>
					{data.played === 0 ? (
						<p
							className={cn("text-[13px] text-muted-foreground", loadingLeague)}
						>
							No {modeLabel(data.mode)} matches yet.
						</p>
					) : (
						<div
							aria-busy={profile.isPlaceholderData}
							className={cn("flex flex-col gap-3.5", loadingLeague)}
						>
							<div className="grid grid-cols-3 gap-2">
								<StatTile label="ELO" value={String(data.rating)} />
								<StatTile label="Matches" value={String(data.played)} />
								<StatTile
									label="Win rate"
									value={formatPercent(data.winRate)}
								/>
							</div>
							<p className="text-[13px] text-muted-foreground">
								{leagueSummary(data)}
							</p>
							<section className="rounded-xl border px-4 py-3.5 shadow-xs">
								<div className="mb-2 flex items-baseline justify-between">
									<h2 className="text-[15px] font-semibold">ELO history</h2>
									<span className="text-xs text-muted-foreground">
										{lastMatchesLabel(data.eloHistory.length)}
									</span>
								</div>
								<EloChart history={data.eloHistory} played={data.played} />
							</section>
							<ProfileRelations
								bestTeammate={data.bestTeammate}
								toughestOpponent={data.toughestOpponent}
							/>
							<PositionStats positions={data.positions} />
						</div>
					)}
					<RecentMatches playerId={data.playerId} matches={data.recent} />
					{data.played > 0 && (
						<LengthStats
							avgDurationMs={data.avgDurationMs}
							shortestMs={data.shortestMs}
							longestMs={data.longestMs}
							className={loadingLeague}
						/>
					)}
				</>
			)}
		</>
	)
}
