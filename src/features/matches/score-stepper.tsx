import { Minus, Plus } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { MAX_SCORE } from "../../../worker/domain/game-rules"
import { parseScore } from "./parse-score"

const NUMBER_CLASS = "w-10 text-center font-mono text-3xl font-bold"

type ScoreInputProps = {
	value: number
	label: string
	className?: string
	onChange: (value: number) => void
}

// The score as a field to type into; anything but 0–99 goes back to the last
// valid score when the field is left.
const ScoreInput = ({ value, label, className, onChange }: ScoreInputProps) => {
	// What is being typed; null shows the score itself.
	const [draft, setDraft] = useState<string | null>(null)

	return (
		<input
			type="text"
			inputMode="numeric"
			pattern="[0-9]*"
			maxLength={2}
			aria-label={label}
			value={draft ?? String(value)}
			onFocus={(event) => event.currentTarget.select()}
			onChange={(event) => {
				setDraft(event.target.value)
				const score = parseScore(event.target.value)
				if (score !== null) onChange(score)
			}}
			onBlur={() => setDraft(null)}
			className={cn(
				NUMBER_CLASS,
				// Bordered like the app's other fields, so it reads as one to type into.
				"h-11 w-14 rounded-md border border-input bg-transparent shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30",
				className,
			)}
		/>
	)
}

type GoalButtonsProps = {
	value: number
	max: number
	// What the buttons change, e.g. "goal: Blue".
	label: string
	// Makes the number a field to type into, named by this label.
	inputLabel?: string
	className?: string
	// Tighter spacing where two sets sit side by side in a narrow box.
	compact?: boolean
	onChange: (value: number) => void
}

export const GoalButtons = ({
	value,
	max,
	label,
	inputLabel,
	className,
	compact = false,
	onChange,
}: GoalButtonsProps) => (
	<div className={cn("flex items-center", compact ? "gap-1" : "gap-2")}>
		<Button
			type="button"
			variant="outline"
			size="icon"
			className={compact ? "size-10" : "size-11"}
			aria-label={`Remove a ${label}`}
			disabled={value <= 0}
			onClick={() => onChange(value - 1)}
		>
			<Minus />
		</Button>
		{inputLabel ? (
			<ScoreInput
				value={value}
				label={inputLabel}
				className={className}
				onChange={onChange}
			/>
		) : (
			<span aria-live="polite" className={cn(NUMBER_CLASS, className)}>
				{value}
			</span>
		)}
		<Button
			type="button"
			variant="outline"
			size="icon"
			className={compact ? "size-10" : "size-11"}
			aria-label={`Add a ${label}`}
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

// A team's final score, typed or set with − / +; sits next to the team name.
export const ScoreStepper = ({ side, score, onChange }: ScoreStepperProps) => {
	const team = side === "blue" ? "Blue" : "Orange"
	return (
		<GoalButtons
			value={score}
			max={MAX_SCORE}
			label={`goal: ${team}`}
			inputLabel={`Score: ${team}`}
			className={side === "blue" ? "text-team-blue" : "text-team-orange"}
			onChange={onChange}
		/>
	)
}
