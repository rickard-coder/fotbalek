import { Link } from "@tanstack/react-router"
import { matchSummary } from "@/lib/match-summary"
import { PAUSED_POLL_MS } from "@/lib/polling"
import { useLiveMatches } from "./use-live-matches"

type NowPlayingProps = { mayResume: boolean }

// On a paused match: the one that took the table, and what resuming does to it.
export const NowPlaying = ({ mayResume }: NowPlayingProps) => {
	const running = useLiveMatches({ pollMs: PAUSED_POLL_MS }).data?.running
	if (!running) return null

	return (
		<p className="text-[13px] wrap-anywhere text-muted-foreground">
			Now playing:{" "}
			<Link
				to="/zapas/zivy/$id"
				params={{ id: running.id }}
				className="font-medium text-foreground underline underline-offset-4"
			>
				{matchSummary({
					...running,
					blue: running.blue.map((seat) => seat.name),
					orange: running.orange.map((seat) => seat.name),
				})}
			</Link>
			{mayResume && ". Resuming pauses it."}
		</p>
	)
}
