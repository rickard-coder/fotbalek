import { cn } from "@/lib/utils"
import type { Mode } from "./slots"

type ModeToggleProps = {
	value: Mode
	onChange: (mode: "1v1" | "2v2") => void
}

const OPTIONS = [
	{ mode: "1v1", label: "1 na 1" },
	{ mode: "2v2", label: "2 na 2" },
] as const

export const ModeToggle = ({ value, onChange }: ModeToggleProps) => (
	<div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-muted p-[3px]">
		{OPTIONS.map(({ mode, label }) => (
			<button
				key={mode}
				type="button"
				aria-pressed={value === mode}
				onClick={() => onChange(mode)}
				className={cn(
					"h-10 rounded-[8px] text-sm font-medium text-muted-foreground",
					value === mode && "bg-background text-foreground shadow-xs",
				)}
			>
				{label}
			</button>
		))}
	</div>
)
