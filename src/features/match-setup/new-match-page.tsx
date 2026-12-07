import { Link } from "@tanstack/react-router"
import { ArrowLeftRight, Shuffle } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { MATCH_MODES } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { ModeToggle } from "./mode-toggle"
import {
	chosenIds,
	emptySlots,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	shuffleSeats,
	slotsForMode,
} from "./slots"
import { TeamSlots } from "./team-slots"
import { usePlayers } from "./use-players"
import { useStartLive } from "./use-start-live"

export const NewMatchPage = () => {
	const me = useMe()
	const players = usePlayers()
	const start = useStartLive()
	const [mode, setMode] = useState<Mode>("2v2")
	const [blue, setBlue] = useState<Slots>(emptySlots(2))
	const [orange, setOrange] = useState<Slots>(emptySlots(2))

	if (me.isPending) return null
	if (!me.data) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Pro zahájení zápasu se přihlas.
			</p>
		)
	}

	const changeMode = (next: Mode) => {
		const resized = slotsForMode({ mode: next, blue, orange })
		setMode(next)
		setBlue(resized.blue)
		setOrange(resized.orange)
	}

	const swap = () => {
		setBlue(orange)
		setOrange(blue)
	}

	const takenIds = chosenIds(blue, orange)
	const complete = takenIds.length === seatCount(mode)

	return (
		<>
			<h1 className="text-lg font-semibold">Nový zápas</h1>
			<ModeToggle value={mode} modes={MATCH_MODES} onChange={changeMode} />
			<span className="text-[13px] text-muted-foreground">
				{mode === "2v1"
					? "Hraje se do 10 gólů. Zápas 2 na 1 se do žebříčku nepočítá."
					: "Hraje se do 10 gólů. Výsledek se započítá do žebříčku."}
			</span>
			<TeamSlots
				side="blue"
				slots={blue}
				players={players.data ?? []}
				takenIds={takenIds}
				canAddPlayer
				onChange={setBlue}
			/>
			<TeamSlots
				side="orange"
				slots={orange}
				players={players.data ?? []}
				takenIds={takenIds}
				canAddPlayer
				onChange={setOrange}
			/>
			{mode === "2v2" && (
				<Button
					type="button"
					variant="outline"
					className="h-11"
					disabled={takenIds.length < 2}
					onClick={() => {
						const shuffled = shuffleSeats({ blue, orange })
						setBlue(shuffled.blue)
						setOrange(shuffled.orange)
					}}
				>
					<Shuffle />
					Rozlosovat týmy náhodně
				</Button>
			)}
			{mode === "2v1" && (
				<Button type="button" variant="outline" className="h-11" onClick={swap}>
					<ArrowLeftRight />
					Prohodit týmy
				</Button>
			)}
			<div className="flex flex-col gap-2 pt-2">
				<Button
					className="h-11"
					disabled={!complete || start.isPending}
					onClick={() =>
						start.mutate({ mode, blue: idsOf(blue), orange: idsOf(orange) })
					}
				>
					Začít zápas
				</Button>
				<Button asChild variant="ghost" className="h-11">
					<Link to="/zapas/vysledek">Zapsat jen konečný výsledek</Link>
				</Button>
			</div>
		</>
	)
}
