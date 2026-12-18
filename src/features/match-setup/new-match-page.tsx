import { Link } from "@tanstack/react-router"
import { ArrowLeftRight, PenLine, Shuffle } from "lucide-react"
import { useState } from "react"
import { ActionsMenu } from "@/components/actions-menu"
import { PageTitle } from "@/components/page-title"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { MATCH_MODES } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { lastMode } from "./last-mode"
import { ModeToggle } from "./mode-toggle"
import {
	chosenIds,
	emptySlots,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	shuffleSeats,
	sidesOf,
	slotsForMode,
} from "./slots"
import { SwapPositionsItem, TeamSlots } from "./team-slots"
import { usePlayers } from "./use-players"
import { useStartLive } from "./use-start-live"
import { WinChanceBar } from "./win-chance-bar"

export const NewMatchPage = () => {
	const me = useMe()
	const players = usePlayers()
	const start = useStartLive()
	const [mode, setMode] = useState<Mode>(lastMode)
	const [blue, setBlue] = useState<Slots>(() => emptySlots(sidesOf(mode).blue))
	const [orange, setOrange] = useState<Slots>(() =>
		emptySlots(sidesOf(mode).orange),
	)

	if (me.isPending) return null
	if (!me.data) {
		return <SignInPrompt text="Pro zahájení zápasu se přihlas." />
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

	const shuffle = () => {
		const shuffled = shuffleSeats({ blue, orange })
		setBlue(shuffled.blue)
		setOrange(shuffled.orange)
	}

	const takenIds = chosenIds(blue, orange)
	const complete = takenIds.length === seatCount(mode)

	return (
		<>
			<PageTitle title="Nový zápas">
				<ActionsMenu>
					{mode === "2v2" && (
						<DropdownMenuItem disabled={takenIds.length < 2} onSelect={shuffle}>
							<Shuffle />
							Rozlosovat týmy náhodně
						</DropdownMenuItem>
					)}
					{mode === "2v1" && (
						<DropdownMenuItem onSelect={swap}>
							<ArrowLeftRight />
							Prohodit týmy
						</DropdownMenuItem>
					)}
					<SwapPositionsItem side="blue" slots={blue} onChange={setBlue} />
					<SwapPositionsItem
						side="orange"
						slots={orange}
						onChange={setOrange}
					/>
					{/* 1 na 1 has no team or position actions to set apart. */}
					{mode !== "1v1" && <DropdownMenuSeparator />}
					<DropdownMenuItem asChild>
						<Link to="/zapas/vysledek">
							<PenLine />
							Zapsat jen konečný výsledek
						</Link>
					</DropdownMenuItem>
				</ActionsMenu>
			</PageTitle>
			<ModeToggle value={mode} modes={MATCH_MODES} onChange={changeMode} />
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
			<WinChanceBar mode={mode} blue={blue} orange={orange} />
			<Button
				className="mt-1.5 h-11"
				disabled={!complete || start.isPending}
				onClick={() =>
					start.mutate({ mode, blue: idsOf(blue), orange: idsOf(orange) })
				}
			>
				Začít zápas
			</Button>
		</>
	)
}
