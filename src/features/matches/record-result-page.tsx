import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftRight } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ActionsMenu } from "@/components/actions-menu"
import { MoreOptions } from "@/components/more-options"
import { PageTitle } from "@/components/page-title"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { lastMode, rememberMode } from "@/features/match-setup/last-mode"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import {
	chosenIds,
	emptySlots,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	sidesOf,
	slotsForMode,
} from "@/features/match-setup/slots"
import { SwapPositionsItem, TeamSlots } from "@/features/match-setup/team-slots"
import { usePlayers } from "@/features/match-setup/use-players"
import { api, failure } from "@/lib/api"
import { fromLocalInput, toLocalInput } from "@/lib/local-datetime"
import { MATCH_MODES } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { checkFinalScore } from "../../../worker/domain/game-rules"
import type { RoleSwap } from "../../../worker/domain/positions"
import { mustOpenOptions, optionsSummary } from "./options-summary"
import { parseMinutes } from "./parse-minutes"
import { pickedPlayedAt } from "./picked-played-at"
import { ResultLine } from "./result-line"
import {
	checkFormSwaps,
	inPlayOrder,
	mirrorSwaps,
	pairSides,
	pairSwaps,
} from "./role-swaps"
import { RoleSwapsEditor } from "./role-swaps-editor"
import { ScoreStepper } from "./score-stepper"
import { WhenFields } from "./when-fields"

export const RecordResultPage = () => {
	const me = useMe()
	const players = usePlayers()
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const [mode, setMode] = useState<Mode>(lastMode)
	const [blue, setBlue] = useState<Slots>(() => emptySlots(sidesOf(mode).blue))
	const [orange, setOrange] = useState<Slots>(() =>
		emptySlots(sidesOf(mode).orange),
	)
	const [scoreBlue, setScoreBlue] = useState(10)
	const [scoreOrange, setScoreOrange] = useState(0)
	const [roleSwaps, setRoleSwaps] = useState<RoleSwap[]>([])
	const [minutes, setMinutes] = useState("")
	const [openedAt] = useState(() => toLocalInput(Date.now()))
	// null until the date is picked; an untouched date logs the moment the server saves it.
	const [pickedAt, setPickedAt] = useState<string | null>(null)
	const playedAt = pickedAt ?? openedAt
	const [optionsOpen, setOptionsOpen] = useState(false)

	const duration = parseMinutes(minutes)

	const record = useMutation({
		mutationFn: async () => {
			const response = await api.api.matches.$post({
				json: {
					mode,
					blue: idsOf(blue),
					orange: idsOf(orange),
					scoreBlue,
					scoreOrange,
					...pickedPlayedAt(pickedAt),
					...(duration.minutes === null
						? {}
						: { durationMinutes: duration.minutes }),
					roleSwaps: inPlayOrder(roleSwaps),
				},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async () => {
			rememberMode(mode)
			await queryClient.invalidateQueries()
			toast.success("Result added.")
			await navigate({ to: "/zapasy" })
		},
		onError: (error) => toast.error(error.message),
	})

	if (me.isPending) return null
	if (!me.data) {
		return <SignInPrompt text="Sign in to add a result." />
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
	const playedAtMs = fromLocalInput(playedAt)
	const validDate = !Number.isNaN(playedAtMs)
	const sides = pairSides({ blue, orange })
	const hasActions = sides.length > 0 || mode === "2v1"

	// An error inside opens the fold, and it stays open once the error is fixed.
	const optionsForced = mustOpenOptions({
		validDate,
		validMinutes: duration.ok,
		swapsOk: swapsCheck.ok,
	})
	if (optionsForced && !optionsOpen) setOptionsOpen(true)

	return (
		<>
			<PageTitle title="Add result">
				{hasActions && (
					<ActionsMenu>
						<SwapPositionsItem side="blue" slots={blue} onChange={setBlue} />
						<SwapPositionsItem
							side="orange"
							slots={orange}
							onChange={setOrange}
						/>
						{mode === "2v1" && (
							<DropdownMenuItem onSelect={swap}>
								<ArrowLeftRight />
								Swap teams
							</DropdownMenuItem>
						)}
					</ActionsMenu>
				)}
			</PageTitle>
			<ModeToggle value={mode} modes={MATCH_MODES} onChange={changeMode} />
			<TeamSlots
				side="blue"
				slots={blue}
				players={players.data ?? []}
				takenIds={takenIds}
				canAddPlayer
				aside={
					<ScoreStepper side="blue" score={scoreBlue} onChange={setScoreBlue} />
				}
				onChange={setBlue}
			/>
			<TeamSlots
				side="orange"
				slots={orange}
				players={players.data ?? []}
				takenIds={takenIds}
				canAddPlayer
				aside={
					<ScoreStepper
						side="orange"
						score={scoreOrange}
						onChange={setScoreOrange}
					/>
				}
				onChange={setOrange}
			/>
			<ResultLine
				check={check}
				complete={complete}
				blue={blue.flatMap((seat) => (seat ? [seat.name] : []))}
				orange={orange.flatMap((seat) => (seat ? [seat.name] : []))}
				scoreBlue={scoreBlue}
				scoreOrange={scoreOrange}
			/>
			<MoreOptions
				summary={optionsSummary({
					playedAt: playedAtMs,
					now: Date.now(),
					minutes: duration.minutes,
					swaps: sides.length > 0 ? roleSwaps.length : null,
					tournament: null,
				})}
				open={optionsOpen || optionsForced}
				onOpenChange={setOptionsOpen}
			>
				<WhenFields
					playedAt={playedAt}
					minutes={minutes}
					onPlayedAtChange={setPickedAt}
					onMinutesChange={setMinutes}
				/>
				<RoleSwapsEditor
					sides={sides}
					swaps={roleSwaps}
					scoreBlue={scoreBlue}
					scoreOrange={scoreOrange}
					error={swapsCheck.ok ? null : swapsCheck.message}
					onChange={setRoleSwaps}
				/>
			</MoreOptions>
			<Button
				className="h-11"
				disabled={
					!check.ok ||
					!swapsCheck.ok ||
					!complete ||
					!validDate ||
					!duration.ok ||
					record.isPending
				}
				onClick={() => record.mutate()}
			>
				Add result
			</Button>
		</>
	)
}
