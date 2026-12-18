import { type Mode, modeLabel } from "@/lib/modes"
import { cn } from "@/lib/utils"

type ModeToggleProps<M extends Mode> = {
	value: M
	modes: readonly M[]
	onChange: (mode: M) => void
	// Names the group of buttons for screen readers, e.g. "Liga".
	label?: string
}

export const ModeToggle = <M extends Mode>({
	value,
	modes,
	onChange,
	label,
}: ModeToggleProps<M>) => (
	<fieldset
		aria-label={label}
		className={cn(
			"grid min-w-0 gap-0.5 rounded-[10px] bg-muted p-[3px]",
			modes.length === 3 ? "grid-cols-3" : "grid-cols-2",
		)}
	>
		{modes.map((mode) => (
			<button
				key={mode}
				type="button"
				aria-pressed={value === mode}
				onClick={() => {
					if (mode !== value) onChange(mode)
				}}
				className={cn(
					"h-10 rounded-[8px] text-sm font-medium text-muted-foreground",
					value === mode && "bg-background text-foreground shadow-xs",
				)}
			>
				{modeLabel(mode)}
			</button>
		))}
	</fieldset>
)
