import { Trophy } from "lucide-react"
import type { TOURNAMENT_MODES } from "@/lib/modes"

type WinnerLineProps = {
	mode: (typeof TOURNAMENT_MODES)[number]
	winner: string
}

export const WinnerLine = ({ mode, winner }: WinnerLineProps) => (
	<span className="flex items-start gap-1.5 text-[15px] font-semibold">
		<Trophy className="mt-[3px] size-4 shrink-0" aria-hidden="true" />
		<span className="min-w-0 wrap-anywhere">
			{mode === "2v2" ? "Winners" : "Winner"}: {winner}
		</span>
	</span>
)
