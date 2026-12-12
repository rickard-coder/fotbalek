import { ArrowDownUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LiveMatch } from "@/lib/api-types"
import { positionLabel } from "@/lib/positions"
import { cn } from "@/lib/utils"

type ScorePanelProps = {
	side: "blue" | "orange"
	seats: LiveMatch["blue"]
	score: number
	showControls: boolean
	showSwap: boolean
	canAdd: boolean
	canRemove: boolean
	canSwap: boolean
	onAdd: () => void
	onRemove: () => void
	onSwap: () => void
}

const GOAL = 10

export const ScorePanel = ({
	side,
	seats,
	score,
	showControls,
	showSwap,
	canAdd,
	canRemove,
	canSwap,
	onAdd,
	onRemove,
	onSwap,
}: ScorePanelProps) => {
	const blue = side === "blue"
	const label = blue ? "Modří" : "Oranžoví"
	const paired = seats.some((seat) => seat.role !== null)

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
				{paired ? (
					showSwap && (
						<Button
							variant="ghost"
							size="sm"
							aria-label={`Prohodit pozice: ${label}`}
							disabled={!canSwap}
							onClick={onSwap}
						>
							<ArrowDownUp />
							Prohodit pozice
						</Button>
					)
				) : (
					<span className="truncate text-[13px] text-muted-foreground">
						{seats.map((seat) => seat.name).join(" · ")}
					</span>
				)}
			</div>
			{paired && (
				<div className="grid grid-cols-2 gap-2 text-[13px]">
					{seats.map((seat) => (
						<span key={seat.id} className="truncate">
							{seat.role && (
								<span className="text-muted-foreground">
									{positionLabel(seat.role)}{" "}
								</span>
							)}
							<span className="font-medium">{seat.name}</span>
						</span>
					))}
				</div>
			)}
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
