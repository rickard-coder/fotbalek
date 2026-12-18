import type { InferResponseType } from "hono/client"
import { ArrowLeftRight, RotateCcw } from "lucide-react"
import { useEffect, useId, useState } from "react"
import { PositionedNames } from "@/components/positioned-names"
import { Button } from "@/components/ui/button"
import { useStartLive } from "@/features/match-setup/use-start-live"
import { TeamLine } from "@/features/matches/team-line"
import type { api } from "@/lib/api"
import { modeLabel } from "@/lib/modes"
import { playedLabel } from "./played-label"
import { rematchLineups } from "./rematch-lineups"

type HomeData = InferResponseType<typeof api.api.home.$get, 200>
type LastMatch = NonNullable<HomeData["lastMatch"]>
type LastMatchCardProps = { match: LastMatch }

const TICK_MS = 30_000
// Below the drafts' 390 px the icons give way, so both labels fit whole at 360.
const NARROW_HIDDEN = "max-[389px]:hidden"

// "před 12 min" keeps counting while the page stays open.
const useNow = () => {
	const [now, setNow] = useState(Date.now)
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), TICK_MS)
		return () => clearInterval(timer)
	}, [])
	return now
}

export const LastMatchCard = ({ match }: LastMatchCardProps) => {
	const headingId = useId()
	const now = useNow()
	const rematch = useStartLive()
	const lineups = rematchLineups(match)
	const blueWon = match.scoreBlue > match.scoreOrange

	return (
		<section
			aria-labelledby={headingId}
			className="flex flex-col gap-2.5 rounded-xl border bg-card px-4 pt-3 pb-3.5 text-card-foreground shadow-xs"
		>
			<div className="flex items-baseline justify-between gap-2">
				<h2 id={headingId} className="text-[15px] font-semibold tracking-tight">
					Poslední zápas
				</h2>
				<span className="text-xs text-muted-foreground">
					{playedLabel({ at: match.playedAt, now })} · {modeLabel(match.mode)}
				</span>
			</div>
			<div className="flex flex-col">
				<TeamLine
					color="bg-team-blue"
					names={<PositionedNames seats={match.blue} />}
					score={match.scoreBlue}
					won={blueWon}
					change={match.ratingChange?.blue ?? null}
				/>
				<TeamLine
					color="bg-team-orange"
					names={<PositionedNames seats={match.orange} />}
					score={match.scoreOrange}
					won={!blueWon}
					change={match.ratingChange?.orange ?? null}
				/>
			</div>
			{match.rematchable && (
				<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
					<Button
						variant="outline"
						className="h-11 gap-1.5 has-[>svg]:px-4"
						disabled={rematch.isPending}
						onClick={() => rematch.mutate(lineups.same)}
					>
						<RotateCcw className={NARROW_HIDDEN} />
						Odveta
					</Button>
					<Button
						variant="outline"
						className="h-11 gap-1.5 has-[>svg]:px-2.5"
						disabled={rematch.isPending}
						onClick={() => rematch.mutate(lineups.swapped)}
					>
						<ArrowLeftRight className={NARROW_HIDDEN} />
						{/* Narrower still, the label shortens rather than spills. */}
						<span className="min-w-0 truncate">Odveta, prohodit strany</span>
					</Button>
				</div>
			)}
		</section>
	)
}
