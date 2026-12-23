import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { ArrowDownUp, Pause, Play, Trophy, Undo2, X } from "lucide-react"
import { useState } from "react"
import { ActionsMenu } from "@/components/actions-menu"
import { LoadError } from "@/components/load-error"
import { PageTitle } from "@/components/page-title"
import { Button } from "@/components/ui/button"
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { ApiError, api, failure } from "@/lib/api"
import type { LiveMatch } from "@/lib/api-types"
import { modeLabel } from "@/lib/modes"
import { mayCancelLive } from "@/lib/permissions"
import { useMe } from "@/lib/use-me"
import { cn } from "@/lib/utils"
import { CancelMatchDialog } from "./cancel-match-dialog"
import { FinishedCard } from "./finished-card"
import { LiveChance } from "./live-chance"
import { liveClock } from "./live-clock"
import { livePollMs, reopenableSince } from "./live-poll"
import { newestLive } from "./newest-live"
import { NowPlaying } from "./now-playing"
import { ScorePanel } from "./score-panel"
import { useLiveActions } from "./use-live-actions"
import { useLiveClock } from "./use-live-clock"
import { useLiveLayout } from "./use-live-layout"
import { useReopenWindow } from "./use-reopen-window"

const isGone = (error: unknown) =>
	error instanceof ApiError && error.status === 404

export const LivePage = () => {
	const { id } = useParams({ from: "/zapas/zivy/$id" })
	const me = useMe()
	const queryClient = useQueryClient()
	const actions = useLiveActions({ id })
	const layout = useLiveLayout()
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
		refetchInterval: ({ state }) =>
			livePollMs({
				match: state.data,
				gone: isGone(state.error),
				now: Date.now(),
			}),
	})
	const match = query.data
	const clock = useLiveClock({
		playingTimeMs: match?.playingTimeMs ?? 0,
		running: match?.status === "live",
		fetchedAt: query.dataUpdatedAt,
	})
	const reopenable = useReopenWindow({
		finishedAt: match ? reopenableSince(match) : null,
	})

	if (isGone(query.error)) {
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<p className="text-sm text-muted-foreground">
					This match no longer exists.
				</p>
				<Link to="/" className="text-sm underline">
					Home
				</Link>
			</div>
		)
	}
	if (!match) {
		return query.isError ? (
			<LoadError error={query.error} onRetry={query.refetch} />
		) : null
	}

	// Only a player of the match, the one who started it, or the admin drives it;
	// everyone else follows the score.
	const mayDrive = mayCancelLive({ viewer: me.data, match })
	const finished = match.status === "finished"
	const paused = match.status === "paused"
	const playing = match.status === "live"
	const busy =
		actions.goal.isPending ||
		actions.undoGoal.isPending ||
		actions.reopen.isPending ||
		actions.removeGoal.isPending ||
		actions.swapRoles.isPending ||
		actions.pause.isPending ||
		actions.resume.isPending
	const pairedSides = (["blue", "orange"] as const).filter((side) =>
		match[side].some((seat) => seat.role !== null),
	)
	const { tournament } = match
	const sideBySide = layout === "sideBySide"
	const panel = {
		compact: layout !== "tall",
		showControls: mayDrive && playing,
		canAdd: !busy,
	}
	const about = (
		<>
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
			{/* The line about the lost connection takes its place. */}
			{!query.isError && <LiveChance match={match} />}
		</>
	)

	return (
		<>
			<PageTitle title={`Match · ${modeLabel(match.mode)}`}>
				<span
					className={cn(
						"font-mono text-[15px] font-semibold whitespace-nowrap",
						paused && "text-muted-foreground",
					)}
				>
					{paused ? `Paused · ${liveClock(clock)}` : liveClock(clock)}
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
								Swap positions: {side === "blue" ? "Blue" : "Orange"}
							</DropdownMenuItem>
						))}
						{playing && (
							<DropdownMenuItem
								disabled={busy}
								onSelect={() => actions.pause.mutate()}
							>
								<Pause />
								Pause
							</DropdownMenuItem>
						)}
						{(pairedSides.length > 0 || playing) && <DropdownMenuSeparator />}
						<DropdownMenuItem
							variant="destructive"
							disabled={actions.cancel.isPending}
							onSelect={() => setCancelling(true)}
						>
							<X />
							Cancel match…
						</DropdownMenuItem>
					</ActionsMenu>
				)}
			</PageTitle>
			{/* Always there, so that a screen reader hears it change. */}
			<p
				role="status"
				className={
					query.isError ? "-mt-2 text-xs text-muted-foreground" : "sr-only"
				}
			>
				{query.isError && "No connection. The score may be out of date."}
			</p>
			{!sideBySide && about}
			<div
				className={cn(
					"grid grid-cols-1",
					layout === "tall" ? "gap-3.5" : "gap-2.5",
					sideBySide && "grid-cols-2",
				)}
			>
				<ScorePanel
					{...panel}
					side="blue"
					seats={match.blue}
					score={match.scoreBlue}
					canRemove={!busy && match.scoreBlue > 0}
					onAdd={() => actions.goal.mutate("blue")}
					onRemove={() => actions.removeGoal.mutate("blue")}
				/>
				{(finished || paused || mayDrive) && (
					<div
						className={cn(
							"flex min-w-0 flex-col gap-2.5 empty:hidden",
							sideBySide && "col-span-2",
							sideBySide && (playing ? "order-last" : "order-first"),
						)}
					>
						{playing && (
							<Button
								variant="outline"
								className="h-11"
								disabled={busy || match.goalLog.length === 0}
								onClick={() => actions.undoGoal.mutate()}
							>
								<Undo2 />
								Undo goal
							</Button>
						)}
						{finished && (
							<FinishedCard
								match={match}
								signedIn={Boolean(me.data)}
								mayReopen={mayDrive && reopenable}
								busy={busy}
								onReopen={() => actions.reopen.mutate()}
							/>
						)}
						{paused && <NowPlaying mayResume={mayDrive} />}
						{paused && mayDrive && (
							<Button
								className="h-11"
								disabled={busy}
								onClick={() => actions.resume.mutate()}
							>
								<Play />
								Resume
							</Button>
						)}
					</div>
				)}
				<ScorePanel
					{...panel}
					side="orange"
					seats={match.orange}
					score={match.scoreOrange}
					canRemove={!busy && match.scoreOrange > 0}
					onAdd={() => actions.goal.mutate("orange")}
					onRemove={() => actions.removeGoal.mutate("orange")}
				/>
			</div>
			{sideBySide && about}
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
