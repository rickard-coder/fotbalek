import { cn } from "@/lib/utils"

export type Period = "total" | "month"

type PeriodToggleProps = {
	value: Period
	// The current month's name, e.g. "December".
	monthLabel: string
	onChange: (period: Period) => void
}

export const PeriodToggle = ({
	value,
	monthLabel,
	onChange,
}: PeriodToggleProps) => {
	const periods = [
		{ period: "total", label: "All time" },
		{ period: "month", label: monthLabel },
	] satisfies { period: Period; label: string }[]
	return (
		<fieldset
			aria-label="Period"
			className="grid w-44 shrink-0 grid-cols-2 gap-0.5 rounded-[10px] bg-muted p-[3px]"
		>
			{periods.map(({ period, label }) => (
				<button
					key={period}
					type="button"
					aria-pressed={value === period}
					onClick={() => {
						if (period !== value) onChange(period)
					}}
					className={cn(
						"h-8 rounded-[8px] text-[13px] font-medium text-muted-foreground",
						value === period && "bg-background text-foreground shadow-xs",
					)}
				>
					{label}
				</button>
			))}
		</fieldset>
	)
}
