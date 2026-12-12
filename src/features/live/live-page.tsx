import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { Pause, Play, Trophy, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useStartLive } from "@/features/match-setup/use-start-live"
import { ApiError, api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { formatClock } from "@/lib/format"
import { leadLine } from "@/lib/lead-line"
import { modeLabel } from "@/lib/modes"
import { mayCancelLive } from "@/lib/permissions"
import { LIVE_POLL_MS, PAUSED_POLL_MS } from "@/lib/polling"
import { useMe } from "@/lib/use-me"
import { winLine } from "@/lib/win-line"
import { CancelMatchDialog } from "./cancel-match-dialog"
import { newestLive } from "./newest-live"
import { ScorePanel } from "./score-panel"
import { useLiveActions } from "./use-live-actions"
import { useLiveClock } from "./use-live-clock"

export const LivePage = () => {
	const { id } = useParams({ from: "/zapas/zivy/$id" })
	const me = useMe()
	const queryClient = useQueryClient()
	const actions = useLiveActions({ id })
	const rematch = useStartLive()
	const query = useQuery({
		queryKey: ["live", id],
		queryFn: async () => {
			const response = await api.api.live[":id"].$get({ param: { id } })
			if (!response.ok) throw await failure(response)
			return newestLive({
				cached: queryClient.getQueryData<LiveMatch>(["live", id]),
				incoming: await response.json(),
			})
		},
		refetchInterval: (query) => {
			if (query.state.status === "error") return false
			const status = query.state.data?.status
			if (status === "live") return LIVE_POLL_MS
			return status === "paused" ? PAUSED_POLL_MS : false
		},
		retry: false,
	})
	const match = query.data
	const clock = useLiveClock({
		playingTimeMs: match?.playingTimeMs ?? 0,
		running: match?.status === "live",
		fetchedAt: query.dataUpdatedAt,
	})

	if (query.isError) {
		const missing =
			query.error instanceof ApiError && query.error.status === 404
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<p className="text-sm text-muted-foreground">
					{missing ? "Tenhle zápas už neběží." : query.error.message}
				</p>
				<Link to="/" className="text-sm underline">
					Zpět na přehled
				</Link>
			</div>
		)
	}
	if (!match) return null

	const signedIn = Boolean(me.data)
	const finished = match.status === "finished"
	const paused = match.status === "paused"
	const playing = match.status === "live"
	const busy =
		actions.goal.isPending ||
		actions.undoGoal.isPending ||
		actions.removeGoal.isPending ||
		actions.swapRoles.isPending ||
		actions.pause.isPending ||
		actions.resume.isPending
	const { lead, remaining } = leadLine(match)
	const seatNames = (seats: typeof match.blue) => seats.map((seat) => seat.name)

	return (
		<>
			<div className="flex items-baseline justify-between">
				<h1 className="text-lg font-semibold">
					Zápas · {modeLabel(match.mode)}
				</h1>
				<span className="text-[13px] text-muted-foreground">
					Hraje se do 10
				</span>
			</div>
			<div className="flex items-center justify-between">
				<span className="font-mono text-2xl font-semibold">
					{formatClock(clock)}
				</span>
				{paused && (
					<span className="text-sm font-medium text-muted-foreground">
						Přerušeno
					</span>
				)}
			</div>
			<ScorePanel
				side="blue"
				seats={match.blue}
				score={match.scoreBlue}
				showControls={signedIn && playing}
				showSwap={signedIn && !finished}
				canAdd={!busy}
				canRemove={!busy && match.scoreBlue > 0}
				canSwap={!busy}
				onAdd={() => actions.goal.mutate("blue")}
				onRemove={() => actions.removeGoal.mutate("blue")}
				onSwap={() => actions.swapRoles.mutate("blue")}
			/>
			{playing && (
				<div className="flex flex-col gap-2 rounded-xl border px-4 py-3">
					<div className="flex flex-col gap-0.5 text-sm">
						<span className="font-semibold">{lead}</span>
						<span className="text-muted-foreground">{remaining}</span>
					</div>
					{signedIn && (
						<Button
							variant="outline"
							className="h-11"
							disabled={busy || match.goalLog.length === 0}
							onClick={() => actions.undoGoal.mutate()}
						>
							<Undo2 />
							Vrátit gól
						</Button>
					)}
				</div>
			)}
			{finished && (
				<div className="flex flex-col gap-3 rounded-xl border px-4 py-3">
					<span className="inline-flex items-center gap-2 text-[15px] font-semibold">
						<Trophy className="size-[18px]" aria-hidden="true" />
						{winLine({
							blue: seatNames(match.blue),
							orange: seatNames(match.orange),
							scoreBlue: match.scoreBlue,
							scoreOrange: match.scoreOrange,
						})}
					</span>
					<div className="grid grid-cols-2 gap-2">
						{signedIn && (
							<Button
								className="h-11"
								disabled={rematch.isPending}
								onClick={() =>
									rematch.mutate({
										mode: match.mode,
										blue: match.blue.map((seat) => seat.id),
										orange: match.orange.map((seat) => seat.id),
									})
								}
							>
								Odveta
							</Button>
						)}
						<Button
							asChild
							variant="outline"
							className={signedIn ? "h-11" : "col-span-2 h-11"}
						>
							<Link to="/">Zpět na přehled</Link>
						</Button>
					</div>
				</div>
			)}
			{paused && signedIn && (
				<Button
					className="h-11"
					disabled={busy}
					onClick={() => actions.resume.mutate()}
				>
					<Play />
					Pokračovat
				</Button>
			)}
			<ScorePanel
				side="orange"
				seats={match.orange}
				score={match.scoreOrange}
				showControls={signedIn && playing}
				showSwap={signedIn && !finished}
				canAdd={!busy}
				canRemove={!busy && match.scoreOrange > 0}
				canSwap={!busy}
				onAdd={() => actions.goal.mutate("orange")}
				onRemove={() => actions.removeGoal.mutate("orange")}
				onSwap={() => actions.swapRoles.mutate("orange")}
			/>
			{signedIn && !finished && (
				<div className="grid grid-cols-2 gap-2">
					{playing && (
						<Button
							variant="outline"
							className="h-11"
							disabled={busy}
							onClick={() => actions.pause.mutate()}
						>
							<Pause />
							Přerušit
						</Button>
					)}
					{mayCancelLive({ viewer: me.data, match }) && (
						<CancelMatchDialog
							disabled={actions.cancel.isPending}
							onConfirm={() => actions.cancel.mutate()}
						/>
					)}
				</div>
			)}
		</>
	)
}
