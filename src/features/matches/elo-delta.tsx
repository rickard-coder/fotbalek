import { cn } from "@/lib/utils"
import { eloChangeLabel, eloChangeTone } from "./elo-change"

type EloDeltaProps = { change: number; className?: string }

// A small coloured "+16" / "−16" that reads as "ELO change +16".
export const EloDelta = ({ change, className }: EloDeltaProps) => (
	<span
		className={cn(
			"font-mono text-xs font-medium",
			eloChangeTone(change),
			className,
		)}
	>
		<span className="sr-only">ELO change </span>
		{eloChangeLabel(change)}
	</span>
)
