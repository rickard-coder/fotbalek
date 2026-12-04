import type { PlayerListItem, Seat } from "@/lib/api-types"
import { cn } from "@/lib/utils"
import { PlayerPicker } from "./player-picker"
import type { Slots } from "./slots"

type TeamSlotsProps = {
	side: "blue" | "orange"
	slots: Slots
	players: PlayerListItem[]
	takenIds: string[]
	canAddPlayer: boolean
	onChange: (slots: Slots) => void
}

export const TeamSlots = ({
	side,
	slots,
	players,
	takenIds,
	canAddPlayer,
	onChange,
}: TeamSlotsProps) => {
	const name = side === "blue" ? "Modří" : "Oranžoví"

	const place = (index: number, seat: Seat | null) =>
		onChange(slots.map((current, at) => (at === index ? seat : current)))

	return (
		<section className="flex flex-col gap-2">
			<span className="inline-flex items-center gap-2 text-sm font-semibold">
				<span
					className={cn(
						"size-2.5 rounded-[3px]",
						side === "blue" ? "bg-team-blue" : "bg-team-orange",
					)}
				/>
				{name}
			</span>
			{slots.map((seat, index) => (
				<PlayerPicker
					// biome-ignore lint/suspicious/noArrayIndexKey: slots are fixed positions
					key={index}
					label={`${index === 0 ? "První" : "Druhý"} hráč: ${name}`}
					value={seat}
					players={players}
					takenIds={takenIds}
					canAddPlayer={canAddPlayer}
					onChange={(next) => place(index, next)}
				/>
			))}
		</section>
	)
}
