import { ArrowDownUp } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import type { RoleSwap } from "../../../worker/domain/positions"
import { EloDelta } from "./elo-delta"
import { swapHint } from "./swap-hint"

type SwapHintProps = { swaps: RoleSwap[] }

const SwapHint = ({ swaps }: SwapHintProps) => {
	if (swaps.length === 0) return null
	const hint = swapHint(swaps)
	return (
		<span className="shrink-0 text-xs text-muted-foreground">
			<span
				aria-hidden="true"
				title={hint.full}
				className="inline-flex items-center gap-0.5"
			>
				<ArrowDownUp className="size-3" />
				{hint.short}
			</span>
			<span className="sr-only">{hint.full}</span>
		</span>
	)
}

type TeamLineProps = {
	color: string
	names: ReactNode
	swaps?: RoleSwap[]
	score: number
	won: boolean
	// The side's rounded ELO change; null shows nothing.
	change: number | null
}

// One side of a finished match: colour, names, the ELO change, then the score.
export const TeamLine = ({
	color,
	names,
	swaps = [],
	score,
	won,
	change,
}: TeamLineProps) => (
	<div className="flex items-center justify-between gap-2 py-[2px]">
		<span className="flex min-w-0 items-center gap-2 text-sm font-medium">
			<span className={cn("size-2 shrink-0 rounded-[2px]", color)} />
			<span className={cn("truncate", won && "font-semibold")}>{names}</span>
			<SwapHint swaps={swaps} />
		</span>
		<span className="flex shrink-0 items-baseline gap-2.5">
			{change !== null && (
				<EloDelta change={change} className="w-[30px] text-right" />
			)}
			<span
				className={cn(
					"w-[22px] text-right font-mono text-base font-semibold",
					!won && "text-muted-foreground",
				)}
			>
				{score}
			</span>
		</span>
	</div>
)
