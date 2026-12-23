import { Button } from "@/components/ui/button"
import type { LiveMatch } from "@/lib/api-types"
import { positionLabel } from "@/lib/positions"
import { cn } from "@/lib/utils"
import { GOAL } from "../../../worker/domain/game-rules"

type ScorePanelProps = {
	side: "blue" | "orange"
	seats: LiveMatch["blue"]
	score: number
	// The score between its buttons in one row, for a low screen.
	compact: boolean
	showControls: boolean
	canAdd: boolean
	canRemove: boolean
	onAdd: () => void
	onRemove: () => void
}

export const ScorePanel = ({
	side,
	seats,
	score,
	compact,
	showControls,
	canAdd,
	canRemove,
	onAdd,
	onRemove,
}: ScorePanelProps) => {
	const blue = side === "blue"
	const label = blue ? "Blue" : "Orange"
	const paired = seats.some((seat) => seat.role !== null)

	const swatch = (
		<span
			className={cn(
				"size-2.5 shrink-0 rounded-[3px]",
				blue ? "bg-team-blue" : "bg-team-orange",
			)}
		/>
	)
	const pair = seats.map((seat) => (
		<span key={seat.id} className="truncate">
			{seat.role && (
				<span className="text-muted-foreground">
					{positionLabel(seat.role)}{" "}
				</span>
			)}
			<span className="font-medium">{seat.name}</span>
		</span>
	))
	const goals = (
		<div
			role="status"
			aria-label={`Score: ${label}`}
			className={cn(
				"text-center font-mono font-bold",
				compact ? "text-6xl" : "text-7xl",
				compact && !showControls && "col-span-full",
			)}
		>
			{score}
		</div>
	)
	const pips = (
		<div aria-hidden="true" className="grid grid-cols-10 gap-1">
			{Array.from({ length: GOAL }, (_, index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed ten pips, all lit in an overtime
					key={index}
					className={cn(
						"h-1.5 rounded-full bg-muted",
						index < score && (blue ? "bg-team-blue" : "bg-team-orange"),
					)}
				/>
			))}
		</div>
	)
	const remove = showControls && (
		<Button
			variant="outline"
			className="h-12 text-xl"
			aria-label={`Remove goal: ${label}`}
			disabled={!canRemove}
			onClick={onRemove}
		>
			−
		</Button>
	)
	const add = showControls && (
		<Button
			className={cn(
				"h-12 text-base text-white hover:opacity-90",
				blue ? "bg-team-blue" : "bg-team-orange",
			)}
			aria-label={`Add goal: ${label}`}
			disabled={!canAdd}
			onClick={onAdd}
		>
			+1 goal
		</Button>
	)

	return (
		<section
			className={cn(
				"flex min-w-0 flex-col gap-2 rounded-xl border",
				compact ? "px-3 py-2.5" : "p-4",
			)}
		>
			{compact && paired ? (
				<div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-[13px]">
					{swatch}
					<span className="sr-only">{label}</span>
					{pair}
				</div>
			) : (
				<div className="flex items-center justify-between gap-2">
					<span className="inline-flex items-center gap-2 text-sm font-semibold">
						{swatch}
						{label}
					</span>
					{!paired && (
						<span className="truncate text-[13px] text-muted-foreground">
							{seats.map((seat) => seat.name).join(" · ")}
						</span>
					)}
				</div>
			)}
			{!compact && paired && (
				<div className="grid grid-cols-2 gap-2 text-[13px]">{pair}</div>
			)}
			{compact ? (
				<>
					<div className="grid grid-cols-[3.5rem_1fr_1.25fr] items-center gap-2">
						{remove}
						{goals}
						{add}
					</div>
					{pips}
				</>
			) : (
				<>
					{goals}
					{pips}
					{showControls && (
						<div className="grid grid-cols-[3.5rem_1fr] gap-2">
							{remove}
							{add}
						</div>
					)}
				</>
			)}
		</section>
	)
}
