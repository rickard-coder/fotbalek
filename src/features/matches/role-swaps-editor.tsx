import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { RoleSwap, Side } from "../../../worker/domain/positions"
import { RoleSwapRow } from "./role-swap-row"
import { nextSwapScore } from "./role-swaps"

type RoleSwapsEditorProps = {
	sides: Side[]
	swaps: RoleSwap[]
	scoreBlue: number
	scoreOrange: number
	error: string | null
	onChange: (swaps: RoleSwap[]) => void
}

export const RoleSwapsEditor = ({
	sides,
	swaps,
	scoreBlue,
	scoreOrange,
	error,
	onChange,
}: RoleSwapsEditorProps) => {
	if (sides.length === 0) return null

	const add = (side: Side) =>
		onChange([
			...swaps,
			{ side, ...nextSwapScore({ swaps, scoreBlue, scoreOrange }) },
		])

	const replace = (index: number, swap: RoleSwap) =>
		onChange(swaps.map((current, at) => (at === index ? swap : current)))

	const remove = (index: number) =>
		onChange(swaps.filter((_, at) => at !== index))

	return (
		<section className="flex flex-col gap-2">
			<h2 className="text-[15px] font-semibold">Prohození pozic</h2>
			{sides.map((side) => {
				const name = side === "blue" ? "Modří" : "Oranžoví"
				return (
					<div key={side} className="flex flex-col gap-2">
						<div className="flex items-center justify-between gap-2">
							<span className="inline-flex items-center gap-2 text-sm font-semibold">
								<span
									className={cn(
										"size-2.5 rounded-[3px]",
										side === "blue" ? "bg-team-blue" : "bg-team-orange",
									)}
								/>
								{name}
							</span>
							<Button
								type="button"
								variant="outline"
								className="h-11"
								aria-label={`Přidat prohození: ${name}`}
								onClick={() => add(side)}
							>
								<Plus />
								Přidat prohození
							</Button>
						</div>
						{swaps.map(
							(swap, index) =>
								swap.side === side && (
									<RoleSwapRow
										// biome-ignore lint/suspicious/noArrayIndexKey: swaps have no id and a row keeps no state
										key={index}
										swap={swap}
										scoreBlue={scoreBlue}
										scoreOrange={scoreOrange}
										onChange={(next) => replace(index, next)}
										onRemove={() => remove(index)}
									/>
								),
						)}
					</div>
				)
			})}
			{error && <p className="text-sm text-destructive">{error}</p>}
		</section>
	)
}
