import { cn } from "@/lib/utils"
import { winLine } from "@/lib/win-line"

type ResultLineProps = {
	check: { ok: true } | { ok: false; message: string }
	complete: boolean
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
}

// What saving the form would log, or why it can't be saved yet.
export const ResultLine = ({ check, complete, ...result }: ResultLineProps) => (
	<p
		className={cn(
			"text-sm text-foreground/80",
			!check.ok && "text-destructive",
			check.ok && !complete && "text-muted-foreground",
		)}
	>
		{!check.ok
			? check.message
			: complete
				? winLine(result)
				: "Pick all the players first."}
	</p>
)
