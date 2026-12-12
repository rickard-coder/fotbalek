import { Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type GoalButtonsProps = {
	value: number
	max: number
	// What the buttons change, e.g. "gól: Modří".
	label: string
	className?: string
	onChange: (value: number) => void
}

export const GoalButtons = ({
	value,
	max,
	label,
	className,
	onChange,
}: GoalButtonsProps) => (
	<div className="flex items-center gap-2">
		<Button
			type="button"
			variant="outline"
			size="icon"
			className="size-11"
			aria-label={`Ubrat ${label}`}
			disabled={value <= 0}
			onClick={() => onChange(value - 1)}
		>
			<Minus />
		</Button>
		<span
			aria-live="polite"
			className={cn("w-10 text-center font-mono text-3xl font-bold", className)}
		>
			{value}
		</span>
		<Button
			type="button"
			variant="outline"
			size="icon"
			className="size-11"
			aria-label={`Přidat ${label}`}
			disabled={value >= max}
			onClick={() => onChange(value + 1)}
		>
			<Plus />
		</Button>
	</div>
)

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
			<GoalButtons
				value={score}
				max={GOAL}
				label={`gól: ${label}`}
				onChange={onChange}
			/>
		</div>
	)
}
