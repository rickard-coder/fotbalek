import { Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ScoreStepperProps = {
	side: "blue" | "orange"
	score: number
	onChange: (score: number) => void
}

const GOAL = 10

export const ScoreStepper = ({ side, score, onChange }: ScoreStepperProps) => {
	const label = side === "blue" ? "Modří" : "Oranžoví"

	return (
		<div className="flex items-center justify-between gap-3">
			<span className="inline-flex items-center gap-2 text-sm font-semibold">
				<span
					className={cn(
						"size-2.5 rounded-[3px]",
						side === "blue" ? "bg-team-blue" : "bg-team-orange",
					)}
				/>
				{label}
			</span>
			<div className="flex items-center gap-2">
				<Button
					type="button"
					variant="outline"
					size="icon"
					className="size-11"
					aria-label={`Ubrat gól: ${label}`}
					disabled={score <= 0}
					onClick={() => onChange(score - 1)}
				>
					<Minus />
				</Button>
				<span
					aria-live="polite"
					className="w-10 text-center font-mono text-3xl font-bold"
				>
					{score}
				</span>
				<Button
					type="button"
					variant="outline"
					size="icon"
					className="size-11"
					aria-label={`Přidat gól: ${label}`}
					disabled={score >= GOAL}
					onClick={() => onChange(score + 1)}
				>
					<Plus />
				</Button>
			</div>
		</div>
	)
}
