import { X } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { formatScore } from "@/lib/format"
import { GOAL } from "../../../worker/domain/game-rules"
import type { RoleSwap } from "../../../worker/domain/positions"
import { GoalButtons } from "./score-stepper"

type RoleSwapRowProps = {
	swap: RoleSwap
	scoreBlue: number
	scoreOrange: number
	onChange: (swap: RoleSwap) => void
	onRemove: () => void
}

export const RoleSwapRow = ({
	swap,
	scoreBlue,
	scoreOrange,
	onChange,
	onRemove,
}: RoleSwapRowProps) => {
	const titleId = useId()
	const score = formatScore(swap.scoreBlue, swap.scoreOrange)
	// A swap happens during play, so neither side has its 10 yet.
	const maxOf = (final: number) => Math.min(final, GOAL - 1)

	return (
		<fieldset
			aria-labelledby={titleId}
			className="flex min-w-0 flex-col gap-1 rounded-lg border px-2.5 py-3"
		>
			<div className="flex items-center justify-between gap-2">
				<span id={titleId} className="text-sm">
					Prohodili při stavu{" "}
					<span className="font-mono font-semibold">{score}</span>
				</span>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="-my-1.5 -mr-1.5 size-11"
					aria-label={`Odebrat prohození při stavu ${score}`}
					onClick={onRemove}
				>
					<X />
				</Button>
			</div>
			<div className="flex items-center justify-between gap-2">
				<GoalButtons
					value={swap.scoreBlue}
					max={maxOf(scoreBlue)}
					label="gól při prohození: Modří"
					className="w-6 text-xl text-team-blue"
					compact
					onChange={(value) => onChange({ ...swap, scoreBlue: value })}
				/>
				<span aria-hidden="true" className="font-mono text-muted-foreground">
					:
				</span>
				<GoalButtons
					value={swap.scoreOrange}
					max={maxOf(scoreOrange)}
					label="gól při prohození: Oranžoví"
					className="w-6 text-xl text-team-orange"
					compact
					onChange={(value) => onChange({ ...swap, scoreOrange: value })}
				/>
			</div>
		</fieldset>
	)
}
