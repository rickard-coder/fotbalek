import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { PositionedNames } from "@/components/positioned-names"
import type { LiveMatch } from "@/lib/api-types"
import { modeLabel } from "@/lib/modes"
import { cn } from "@/lib/utils"

type TeamLineProps = {
	color: string
	seats: LiveMatch["blue"]
	score: number
	leading: boolean
}

const TeamLine = ({ color, seats, score, leading }: TeamLineProps) => (
	<div className="flex items-center justify-between gap-2 py-[3px]">
		<span className="flex min-w-0 items-center gap-2 font-medium">
			<span className={cn("size-2 shrink-0 rounded-[2px]", color)} />
			<span className="truncate">
				<PositionedNames seats={seats} />
			</span>
		</span>
		<span
			className={cn(
				"font-mono text-lg font-semibold",
				!leading && "text-muted-foreground",
			)}
		>
			{score}
		</span>
	</div>
)

type LiveCardProps = { match: LiveMatch }

export const LiveCard = ({ match }: LiveCardProps) => (
	<Link
		to="/zapas/zivy/$id"
		params={{ id: match.id }}
		className="block rounded-xl border px-3.5 py-3 shadow-xs"
	>
		<div className="mb-1.5 flex items-center justify-between">
			<span className="inline-flex items-center gap-1.5 text-xs font-medium text-live-foreground">
				<span className="size-[7px] rounded-full bg-live" />
				Probíhá · {modeLabel(match.mode)} · do 10, o 2 góly
			</span>
			<span className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground">
				Otevřít
				<ChevronRight className="size-3.5" aria-hidden="true" />
			</span>
		</div>
		<TeamLine
			color="bg-team-blue"
			seats={match.blue}
			score={match.scoreBlue}
			leading={match.scoreBlue >= match.scoreOrange}
		/>
		<TeamLine
			color="bg-team-orange"
			seats={match.orange}
			score={match.scoreOrange}
			leading={match.scoreOrange >= match.scoreBlue}
		/>
	</Link>
)
