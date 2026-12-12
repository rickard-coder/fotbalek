import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftRight } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import {
	chosenIds,
	emptySlots,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	slotsForMode,
} from "@/features/match-setup/slots"
import { TeamSlots } from "@/features/match-setup/team-slots"
import { usePlayers } from "@/features/match-setup/use-players"
import { api, failure } from "@/lib/api"
import { fromLocalInput, toLocalInput } from "@/lib/local-datetime"
import { MATCH_MODES } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { winLine } from "@/lib/win-line"
import { checkFinalScore } from "../../../worker/domain/game-rules"
import type { RoleSwap } from "../../../worker/domain/positions"
import {
	checkFormSwaps,
	inPlayOrder,
	mirrorSwaps,
	pairSides,
	pairSwaps,
} from "./role-swaps"
import { RoleSwapsEditor } from "./role-swaps-editor"
import { ScoreStepper } from "./score-stepper"

export const RecordResultPage = () => {
	const me = useMe()
	const players = usePlayers()
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const [mode, setMode] = useState<Mode>("2v2")
	const [blue, setBlue] = useState<Slots>(emptySlots(2))
	const [orange, setOrange] = useState<Slots>(emptySlots(2))
	const [scoreBlue, setScoreBlue] = useState(10)
	const [scoreOrange, setScoreOrange] = useState(0)
	const [roleSwaps, setRoleSwaps] = useState<RoleSwap[]>([])
	const [minutes, setMinutes] = useState("")
	const [playedAt, setPlayedAt] = useState(() => toLocalInput(Date.now()))

	const record = useMutation({
		mutationFn: async () => {
			const duration = Number.parseInt(minutes, 10)
			const response = await api.api.matches.$post({
				json: {
					mode,
					blue: idsOf(blue),
					orange: idsOf(orange),
					scoreBlue,
					scoreOrange,
					playedAt: fromLocalInput(playedAt),
					...(duration > 0 ? { durationMinutes: duration } : {}),
					roleSwaps: inPlayOrder(roleSwaps),
				},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries()
			toast.success("Zápas zapsán.")
			await navigate({ to: "/zapasy" })
		},
		onError: (error) => toast.error(error.message),
	})

	if (me.isPending) return null
	if (!me.data) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Pro zapsání výsledku se přihlas.
			</p>
		)
	}

	const changeMode = (next: Mode) => {
		const resized = slotsForMode({ mode: next, blue, orange })
		setMode(next)
		setBlue(resized.blue)
		setOrange(resized.orange)
		setRoleSwaps(pairSwaps({ swaps: roleSwaps, ...resized }))
	}

	const swap = () => {
		setBlue(orange)
		setOrange(blue)
		setScoreBlue(scoreOrange)
		setScoreOrange(scoreBlue)
		setRoleSwaps(mirrorSwaps(roleSwaps))
	}

	const takenIds = chosenIds(blue, orange)
	const check = checkFinalScore({ scoreBlue, scoreOrange })
	const swapsCheck = checkFormSwaps({
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		swaps: roleSwaps,
	})
	const complete = takenIds.length === seatCount(mode)
	const validDate = !Number.isNaN(fromLocalInput(playedAt))

	return (
		<>
			<h1 className="text-lg font-semibold">Zapsat výsledek</h1>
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
			{mode === "2v1" && (
				<Button type="button" variant="outline" className="h-11" onClick={swap}>
					<ArrowLeftRight />
					Prohodit týmy
				</Button>
			)}
			<ScoreStepper side="blue" score={scoreBlue} onChange={setScoreBlue} />
			<ScoreStepper
				side="orange"
				score={scoreOrange}
				onChange={setScoreOrange}
			/>
			<p
				className={
					check.ok ? "text-sm text-foreground/80" : "text-sm text-destructive"
				}
			>
				{check.ok
					? winLine({
							blue: blue.flatMap((seat) => (seat ? [seat.name] : [])),
							orange: orange.flatMap((seat) => (seat ? [seat.name] : [])),
							scoreBlue,
							scoreOrange,
						})
					: check.message}
			</p>
			<RoleSwapsEditor
				sides={pairSides({ blue, orange })}
				swaps={roleSwaps}
				scoreBlue={scoreBlue}
				scoreOrange={scoreOrange}
				error={swapsCheck.ok ? null : swapsCheck.message}
				onChange={setRoleSwaps}
			/>
			<div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="duration">Délka (min)</Label>
					<Input
						id="duration"
						type="number"
						inputMode="numeric"
						min={1}
						placeholder="nepovinné"
						value={minutes}
						onChange={(event) => setMinutes(event.target.value)}
					/>
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="played-at">Kdy se hrálo</Label>
					<Input
						id="played-at"
						type="datetime-local"
						value={playedAt}
						onChange={(event) => setPlayedAt(event.target.value)}
					/>
				</div>
			</div>
			<Button
				className="h-11"
				disabled={
					!check.ok ||
					!swapsCheck.ok ||
					!complete ||
					!validDate ||
					record.isPending
				}
				onClick={() => record.mutate()}
			>
				Zapsat výsledek
			</Button>
		</>
	)
}
