import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { ArrowDownUp, Pause, Play, Trophy, Undo2, X } from "lucide-react"
import { useState } from "react"
import { ActionsMenu } from "@/components/actions-menu"
import { PageTitle } from "@/components/page-title"
import { Button } from "@/components/ui/button"
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { useStartLive } from "@/features/match-setup/use-start-live"
import { ApiError, api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { formatClock } from "@/lib/format"
import { modeLabel } from "@/lib/modes"
import { mayCancelLive } from "@/lib/permissions"
import { LIVE_POLL_MS, PAUSED_POLL_MS } from "@/lib/polling"
import { useMe } from "@/lib/use-me"
import { cn } from "@/lib/utils"
import { winLine } from "@/lib/win-line"
import { CancelMatchDialog } from "./cancel-match-dialog"
import { newestLive } from "./newest-live"
import { ScorePanel } from "./score-panel"
import { useLiveActions } from "./use-live-actions"
import { useLiveClock } from "./use-live-clock"
import { useReopenWindow } from "./use-reopen-window"

export const LivePage = () => {
	const { id } = useParams({ from: "/zapas/zivy/$id" })
	const me = useMe()
	const queryClient = useQueryClient()
	const actions = useLiveActions({ id })
	const rematch = useStartLive()
	const [cancelling, setCancelling] = useState(false)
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
	// A match finished by live scoring keeps its last goal time as the finish.
	const reopenable = useReopenWindow({
		finishedAt:
			match?.status === "finished" && match.goalLog.length > 0
				? match.lastScoreAt
				: null,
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
	// Only a player of the match, the one who started it, or the admin drives it;
	// everyone else follows the score.
	const mayDrive = mayCancelLive({ viewer: me.data, match })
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
	const pairedSides = (["blue", "orange"] as const).filter((side) =>
		match[side].some((seat) => seat.role !== null),
	)
	const seatNames = (seats: typeof match.blue) => seats.map((seat) => seat.name)
	// A tournament match goes back to its tournament; a rematch would be outside it.
	const { tournament } = match
	const offersRematch = signedIn && tournament === null

	return (
		<>
			<PageTitle title={`Zápas · ${modeLabel(match.mode)}`}>
				<span
					className={cn(
						"font-mono text-[15px] font-semibold whitespace-nowrap",
						paused && "text-muted-foreground",
					)}
				>
					{paused ? `Přerušeno · ${formatClock(clock)}` : formatClock(clock)}
				</span>
				{mayDrive && !finished && (
					<ActionsMenu>
						{pairedSides.map((side) => (
							<DropdownMenuItem
								key={side}
								disabled={busy}
								onSelect={() => actions.swapRoles.mutate(side)}
							>
								<ArrowDownUp />
								Prohodit pozice: {side === "blue" ? "Modří" : "Oranžoví"}
							</DropdownMenuItem>
						))}
						{playing && (
							<DropdownMenuItem
								disabled={busy}
								onSelect={() => actions.pause.mutate()}
							>
								<Pause />
								Přerušit zápas
							</DropdownMenuItem>
						)}
						{(pairedSides.length > 0 || playing) && <DropdownMenuSeparator />}
						<DropdownMenuItem
							variant="destructive"
							disabled={actions.cancel.isPending}
							onSelect={() => setCancelling(true)}
						>
							<X />
							Zrušit zápas…
						</DropdownMenuItem>
					</ActionsMenu>
				)}
			</PageTitle>
			{tournament && (
				<Link
					to="/turnaje/$id"
					params={{ id: tournament.id }}
					className="-mt-2 inline-flex min-w-0 items-center gap-1.5 self-start text-[13px] font-medium text-muted-foreground underline-offset-4 hover:underline"
				>
					<Trophy className="size-3.5 shrink-0" aria-hidden="true" />
					<span className="truncate">{tournament.name}</span>
				</Link>
			)}
			<ScorePanel
				side="blue"
				seats={match.blue}
				score={match.scoreBlue}
				showControls={mayDrive && playing}
				canAdd={!busy}
				canRemove={!busy && match.scoreBlue > 0}
				onAdd={() => actions.goal.mutate("blue")}
				onRemove={() => actions.removeGoal.mutate("blue")}
			/>
			{playing && mayDrive && (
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
						{tournament && (
							<Button asChild className="h-11">
								<Link to="/turnaje/$id" params={{ id: tournament.id }}>
									Zpět na turnaj
								</Link>
							</Button>
						)}
						{offersRematch && (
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
							className={
								tournament || offersRematch ? "h-11" : "col-span-2 h-11"
							}
						>
							<Link to="/">Zpět na přehled</Link>
						</Button>
						{mayDrive && reopenable && (
							<Button
								variant="secondary"
								className="col-span-2 h-11"
								disabled={busy}
								onClick={() => actions.undoGoal.mutate()}
							>
								<Undo2 />
								Vrátit gól
							</Button>
						)}
					</div>
				</div>
			)}
			{paused && mayDrive && (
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
				showControls={mayDrive && playing}
				canAdd={!busy}
				canRemove={!busy && match.scoreOrange > 0}
				onAdd={() => actions.goal.mutate("orange")}
				onRemove={() => actions.removeGoal.mutate("orange")}
			/>
			{mayDrive && (
				<CancelMatchDialog
					open={cancelling}
					onOpenChange={setCancelling}
					onConfirm={() => actions.cancel.mutate()}
				/>
			)}
		</>
	)
}
