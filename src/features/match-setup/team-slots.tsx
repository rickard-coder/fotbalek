import { ArrowDownUp } from "lucide-react"
import type { ReactNode } from "react"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { PlayerListItem, Seat } from "@/lib/api-types"
import { positionLabel } from "@/lib/positions"
import { cn } from "@/lib/utils"
import { ROLES } from "../../../worker/domain/positions"
import { PlayerPicker } from "./player-picker"
import { hasPositions, type Slots, swapPositions } from "./slots"

type TeamSlotsProps = {
	side: "blue" | "orange"
	slots: Slots
	players: PlayerListItem[]
	takenIds: string[]
	canAddPlayer: boolean
	// Shown right of the team name, e.g. the team's goal buttons.
	aside?: ReactNode
	onChange: (slots: Slots) => void
}

const teamName = (side: "blue" | "orange") =>
	side === "blue" ? "Blue" : "Orange"

export const TeamSlots = ({
	side,
	slots,
	players,
	takenIds,
	canAddPlayer,
	aside,
	onChange,
}: TeamSlotsProps) => {
	const name = teamName(side)
	const paired = hasPositions(slots)

	const place = (index: number, seat: Seat | null) =>
		onChange(slots.map((current, at) => (at === index ? seat : current)))

	return (
		<section className="flex flex-col gap-2">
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
				{aside}
			</div>
			{slots.map((seat, index) => (
				<div
					// biome-ignore lint/suspicious/noArrayIndexKey: slots are fixed positions
					key={index}
					className={cn(
						paired &&
							"grid grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-2",
					)}
				>
					{paired && (
						<span
							className={cn(
								"flex items-center text-[13px] text-muted-foreground",
								seat ? "min-h-12" : "min-h-9",
							)}
						>
							{positionLabel(ROLES[index])}
						</span>
					)}
					<PlayerPicker
						label={
							paired
								? `${positionLabel(ROLES[index])}: ${name}`
								: `Player: ${name}`
						}
						value={seat}
						players={players}
						takenIds={takenIds}
						canAddPlayer={canAddPlayer}
						onChange={(next) => place(index, next)}
					/>
				</div>
			))}
		</section>
	)
}

type SwapPositionsItemProps = {
	side: "blue" | "orange"
	slots: Slots
	onChange: (slots: Slots) => void
}

// The ⋯ menu item that swaps a pair's Defense and Attack; nothing for a lone player.
export const SwapPositionsItem = ({
	side,
	slots,
	onChange,
}: SwapPositionsItemProps) => {
	if (!hasPositions(slots)) return null
	return (
		<DropdownMenuItem
			disabled={slots.every((seat) => seat === null)}
			onSelect={() => onChange(swapPositions(slots))}
		>
			<ArrowDownUp />
			Swap positions: {teamName(side)}
		</DropdownMenuItem>
	)
}
