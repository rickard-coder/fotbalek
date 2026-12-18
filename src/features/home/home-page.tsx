import {
	keepPreviousData,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronRight, PenLine, Plus } from "lucide-react"
import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LeaderboardList } from "@/features/leaderboard/leaderboard-list"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { api, failure } from "@/lib/api"
import { leagueCaption, useLeague } from "@/lib/league"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { plural } from "@/lib/plural"
import { LIVE_POLL_MS, SLOW_POLL_MS } from "@/lib/polling"
import { useMe } from "@/lib/use-me"
import { LastMatchCard } from "./last-match-card"
import { LiveCard } from "./live-card"
import { PausedList } from "./paused-list"

export const HomePage = () => {
	const me = useMe()
	const [league, setLeague] = useLeague()
	const queryClient = useQueryClient()
	const liveIds = useRef<string | null>(null)
	const live = useQuery({
		queryKey: ["live"],
		queryFn: async () => {
			const response = await api.api.live.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: LIVE_POLL_MS,
	})
	const home = useQuery({
		queryKey: ["home", league],
		// The previous league stays on screen until the picked one loads.
		placeholderData: keepPreviousData,
		queryFn: async () => {
			const response = await api.api.home.$get({ query: { mode: league } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		refetchInterval: SLOW_POLL_MS,
	})

	const data = home.data
	const unfinished = live.data
		? [live.data.running, ...live.data.paused].map((match) => match?.id).join()
		: null
	const idle = live.data?.running === null && live.data.paused.length === 0

	useEffect(() => {
		if (unfinished === null) return
		if (liveIds.current !== null && liveIds.current !== unfinished) {
			queryClient.invalidateQueries({ queryKey: ["home"] })
		}
		liveIds.current = unfinished
	}, [unfinished, queryClient])

	return (
		<>
			{me.data && (
				<div className="grid grid-cols-2 gap-2">
					<Button asChild className="h-11">
						<Link to="/zapas/novy">
							<Plus />
							Nový zápas
						</Link>
					</Button>
					<Button asChild variant="outline" className="h-11">
						<Link to="/zapas/vysledek">
							<PenLine />
							Zapsat výsledek
						</Link>
					</Button>
				</div>
			)}
			{home.isError && (
				<p className="text-sm text-destructive">{home.error.message}</p>
			)}
			{live.data?.running && <LiveCard match={live.data.running} />}
			{live.data && <PausedList matches={live.data.paused} />}
			{/* A rematch needs an account, and waits while another match is on. */}
			{me.data && idle && data?.lastMatch && (
				<LastMatchCard match={data.lastMatch} />
			)}
			<Card className="gap-0 overflow-hidden py-0 shadow-xs">
				<div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
					<h2 className="text-[15px] font-semibold tracking-tight">Žebříček</h2>
					{data && (
						<span className="text-xs text-muted-foreground">
							podle ELO · {data.playerCount}{" "}
							{plural({
								count: data.playerCount,
								one: "hráč",
								few: "hráči",
								many: "hráčů",
							})}
						</span>
					)}
				</div>
				<div className="flex flex-col gap-2 px-4 pb-3">
					<ModeToggle
						label="Liga"
						modes={MATCH_MODES}
						value={league}
						onChange={setLeague}
					/>
					{data && (
						<span className="text-xs text-muted-foreground">
							{leagueCaption({ mode: league, matchCount: data.matchCount })}
						</span>
					)}
				</div>
				{data?.leaderboard.length === 0 && (
					<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
						Zatím nikdo neodehrál zápas {modeLabel(league)}.
					</p>
				)}
				{data && <LeaderboardList rows={data.leaderboard} />}
				<Link
					to="/zebricek"
					className="flex h-11 items-center justify-center gap-1 border-t text-[13px] font-medium"
				>
					Celý žebříček
					<ChevronRight className="size-3.5" aria-hidden="true" />
				</Link>
			</Card>
		</>
	)
}
