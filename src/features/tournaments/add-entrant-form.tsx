import { useState } from "react"
import { Button } from "@/components/ui/button"
import { PlayerPicker } from "@/features/match-setup/player-picker"
import { usePlayers } from "@/features/match-setup/use-players"
import type { Seat } from "@/lib/api-types"

type AddEntrantFormProps = {
	mode: "1v1" | "2v2"
	takenIds: string[]
	pending: boolean
	onAdd: (playerIds: string[]) => void
}

export const AddEntrantForm = ({
	mode,
	takenIds,
	pending,
	onAdd,
}: AddEntrantFormProps) => {
	const players = usePlayers()
	const size = mode === "2v2" ? 2 : 1
	const [picked, setPicked] = useState<(Seat | null)[]>(
		Array.from({ length: size }, () => null),
	)
	const chosen = picked.filter((seat) => seat !== null)

	return (
		<div className="flex flex-col gap-2">
			{picked.map((seat, index) => (
				<PlayerPicker
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed-length slots
					key={index}
					label={size === 2 ? `Hráč ${index + 1}` : "Přidat účastníka"}
					value={seat}
					players={players.data ?? []}
					takenIds={[...takenIds, ...chosen.map(({ id }) => id)]}
					canAddPlayer
					onChange={(next) =>
						setPicked(
							picked.map((current, at) => (at === index ? next : current)),
						)
					}
				/>
			))}
			<Button
				type="button"
				variant="outline"
				disabled={pending || chosen.length < size}
				onClick={() => {
					onAdd(chosen.map(({ id }) => id))
					setPicked(Array.from({ length: size }, () => null))
				}}
			>
				{size === 2 ? "Přidat dvojici" : "Přidat účastníka"}
			</Button>
		</div>
	)
}
