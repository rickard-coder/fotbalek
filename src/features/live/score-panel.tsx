import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ScorePanelProps = {
	side: "blue" | "orange"
	names: string
	score: number
	showControls: boolean
	canAdd: boolean
	canRemove: boolean
	onAdd: () => void
	onRemove: () => void
}

const GOAL = 10

export const ScorePanel = ({
	side,
	names,
	score,
	showControls,
	canAdd,
	canRemove,
	onAdd,
	onRemove,
}: ScorePanelProps) => {
	const blue = side === "blue"
	const label = blue ? "Modří" : "Oranžoví"

	return (
		<section className="flex flex-col gap-2 rounded-xl border p-4">
			<div className="flex items-center justify-between gap-2">
				<span className="inline-flex items-center gap-2 text-sm font-semibold">
					<span
						className={cn(
							"size-2.5 rounded-[3px]",
							blue ? "bg-team-blue" : "bg-team-orange",
						)}
					/>
					{label}
				</span>
				<span className="truncate text-[13px] text-muted-foreground">
					{names}
				</span>
			</div>
			<div
				role="status"
				aria-label={`Skóre: ${label}`}
				className="text-center font-mono text-7xl font-bold"
			>
				{score}
			</div>
			<div aria-hidden="true" className="grid grid-cols-10 gap-1">
				{Array.from({ length: GOAL }, (_, index) => (
					<span
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed ten pips
						key={index}
						className={cn(
							"h-1.5 rounded-full bg-muted",
							index < score && (blue ? "bg-team-blue" : "bg-team-orange"),
						)}
					/>
				))}
			</div>
			{showControls && (
				<div className="grid grid-cols-[3.5rem_1fr] gap-2">
					<Button
						variant="outline"
						className="h-12 text-xl"
						aria-label={`Ubrat gól: ${label}`}
						disabled={!canRemove}
						onClick={onRemove}
					>
						−
					</Button>
					<Button
						className={cn(
							"h-12 text-base text-white hover:opacity-90",
							blue ? "bg-team-blue" : "bg-team-orange",
						)}
						aria-label={`Přidat gól: ${label}`}
						disabled={!canAdd}
						onClick={onAdd}
					>
						+1 gól
					</Button>
				</div>
			)}
		</section>
	)
}
