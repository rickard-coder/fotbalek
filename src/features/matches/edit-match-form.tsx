import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftRight, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { ActionsMenu } from "@/components/actions-menu"
import { MoreOptions } from "@/components/more-options"
import { PageTitle } from "@/components/page-title"
import { Button } from "@/components/ui/button"
import {
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import {
	chosenIds,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	slotsForMode,
} from "@/features/match-setup/slots"
import { SwapPositionsItem, TeamSlots } from "@/features/match-setup/team-slots"
import { usePlayers } from "@/features/match-setup/use-players"
import { api, failure } from "@/lib/api"
import type { MatchItem } from "@/lib/api-types"
import { dayLabel } from "@/lib/format"
import { fromLocalInput, toLocalInput } from "@/lib/local-datetime"
import { matchSummary } from "@/lib/match-summary"
import { MATCH_MODES } from "@/lib/modes"
import { checkFinalScore } from "../../../worker/domain/game-rules"
import type { RoleSwap } from "../../../worker/domain/positions"
import { DeleteMatchDialog } from "./delete-match-dialog"
import {
	editMatchChanges,
	formSwapsOf,
	listedTournamentId,
	originalMinutes,
} from "./edit-match-changes"
import { formatMatchMeta } from "./format-match-meta"
import { mustOpenOptions, optionsSummary } from "./options-summary"
import { parseMinutes } from "./parse-minutes"
import { ResultLine } from "./result-line"
import { checkFormSwaps, mirrorSwaps, pairSides, pairSwaps } from "./role-swaps"
import { RoleSwapsEditor } from "./role-swaps-editor"
import { ScoreStepper } from "./score-stepper"
import { useDeleteMatch } from "./use-delete-match"
import { useTournaments } from "./use-tournaments"
import { WhenFields } from "./when-fields"

type EditMatchFormProps = { match: MatchItem }

const NO_TOURNAMENT = "none"
const CHANGED_MEANWHILE =
	"Someone else changed this match. This is their version, so make your edit again."

export const EditMatchForm = ({ match }: EditMatchFormProps) => {
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const players = usePlayers()
	const tournaments = useTournaments()
	const remove = useDeleteMatch({
		onDeleted: () => navigate({ to: "/zapasy" }),
	})
	const [mode, setMode] = useState<Mode>(match.mode)
	const [blue, setBlue] = useState<Slots>(match.blue)
	const [orange, setOrange] = useState<Slots>(match.orange)
	const [scoreBlue, setScoreBlue] = useState(match.scoreBlue)
	const [scoreOrange, setScoreOrange] = useState(match.scoreOrange)
	const [roleSwaps, setRoleSwaps] = useState<RoleSwap[]>(() =>
		formSwapsOf(match),
	)
	const [playedAt, setPlayedAt] = useState(toLocalInput(match.playedAt))
	const [minutes, setMinutes] = useState(originalMinutes(match.durationMs))
	const [tournamentId, setTournamentId] = useState(
		match.tournamentId ?? NO_TOURNAMENT,
	)
	const [deleting, setDeleting] = useState(false)
	const [optionsOpen, setOptionsOpen] = useState(false)

	const shownTournament = listedTournamentId({
		id: tournamentId === NO_TOURNAMENT ? null : tournamentId,
		listed: tournaments.data,
	})
	const chosenTournament = mode === "2v1" ? null : shownTournament
	const changes = editMatchChanges({
		match: {
			...match,
			tournamentId: listedTournamentId({
				id: match.tournamentId,
				listed: tournaments.data,
			}),
		},
		form: {
			mode,
			blue: idsOf(blue),
			orange: idsOf(orange),
			scoreBlue,
			scoreOrange,
			playedAt,
			minutes,
			tournamentId: chosenTournament,
			roleSwaps,
		},
	})

	const save = useMutation({
		mutationFn: async () => {
			const response = await api.api.matches[":id"].$patch({
				param: { id: match.id },
				json: { version: match.version, ...changes },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries()
			toast.success("Saved.")
			await navigate({ to: "/zapasy" })
		},
		onError: async (error) => {
			const queryKey = ["match", match.id]
			await queryClient.invalidateQueries({ queryKey })
			const stored = queryClient.getQueryData<MatchItem>(queryKey)
			toast.error(
				stored && stored.version !== match.version
					? CHANGED_MEANWHILE
					: error.message,
			)
		},
	})

	const check = checkFinalScore({ scoreBlue, scoreOrange, stored: match })
	const swapsCheck = checkFormSwaps({
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		swaps: roleSwaps,
	})
	const taken = chosenIds(blue, orange)
	const lineupFull = taken.length === seatCount(mode)
	const playedAtMs = fromLocalInput(playedAt)
	const validDate = !Number.isNaN(playedAtMs)
	const duration = parseMinutes(minutes)
	const sides = pairSides({ blue, orange })
	const offered = (tournaments.data ?? []).filter(
		(listed) => listed.mode === mode || listed.id === shownTournament,
	)
	const tournamentName =
		tournaments.data?.find((listed) => listed.id === chosenTournament)?.name ??
		null
	const names = (slots: Slots) =>
		slots.flatMap((seat) => (seat ? [seat.name] : []))
	const unchanged = Object.keys(changes).length === 0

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

	// An error inside opens the fold, and it stays open once the error is fixed.
	const optionsForced = mustOpenOptions({
		validDate,
		validMinutes: duration.ok,
		swapsOk: swapsCheck.ok,
	})
	if (optionsForced && !optionsOpen) setOptionsOpen(true)

	return (
		<>
			<PageTitle title="Edit match">
				<ActionsMenu>
					<SwapPositionsItem side="blue" slots={blue} onChange={setBlue} />
					<SwapPositionsItem
						side="orange"
						slots={orange}
						onChange={setOrange}
					/>
					<DropdownMenuItem onSelect={swap}>
						<ArrowLeftRight />
						Swap teams
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						variant="destructive"
						onSelect={() => setDeleting(true)}
					>
						<Trash2 />
						Delete match…
					</DropdownMenuItem>
				</ActionsMenu>
			</PageTitle>
			<span className="text-[13px] text-muted-foreground">
				{dayLabel({ ts: match.playedAt, now: Date.now() })}{" "}
				{formatMatchMeta(match)}
				{match.edited ? " · edited" : ""}
			</span>
			<ModeToggle value={mode} modes={MATCH_MODES} onChange={changeMode} />
			<TeamSlots
				side="blue"
				slots={blue}
				players={players.data ?? []}
				takenIds={taken}
				canAddPlayer={false}
				aside={
					<ScoreStepper side="blue" score={scoreBlue} onChange={setScoreBlue} />
				}
				onChange={setBlue}
			/>
			<TeamSlots
				side="orange"
				slots={orange}
				players={players.data ?? []}
				takenIds={taken}
				canAddPlayer={false}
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
				complete={lineupFull}
				blue={names(blue)}
				orange={names(orange)}
				scoreBlue={scoreBlue}
				scoreOrange={scoreOrange}
			/>
			<MoreOptions
				summary={optionsSummary({
					playedAt: playedAtMs,
					now: Date.now(),
					minutes: duration.minutes,
					swaps: sides.length > 0 ? roleSwaps.length : null,
					tournament: tournamentName,
				})}
				open={optionsOpen || optionsForced}
				onOpenChange={setOptionsOpen}
			>
				<WhenFields
					playedAt={playedAt}
					minutes={minutes}
					onPlayedAtChange={setPlayedAt}
					onMinutesChange={setMinutes}
				/>
				{mode === "2v1" ? (
					<p className="text-[13px] text-muted-foreground">
						A 2v1 match can't be in a tournament.
					</p>
				) : (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="tournament">Tournament</Label>
						<Select
							value={shownTournament ?? NO_TOURNAMENT}
							onValueChange={setTournamentId}
						>
							<SelectTrigger id="tournament" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={NO_TOURNAMENT}>No tournament</SelectItem>
								{offered.map((listed) => (
									<SelectItem key={listed.id} value={listed.id}>
										{listed.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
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
					!lineupFull ||
					!validDate ||
					!duration.ok ||
					unchanged ||
					save.isPending
				}
				onClick={() => save.mutate()}
			>
				Save changes
			</Button>
			<DeleteMatchDialog
				open={deleting}
				summary={matchSummary({
					blue: names(match.blue),
					orange: names(match.orange),
					scoreBlue: match.scoreBlue,
					scoreOrange: match.scoreOrange,
				})}
				onOpenChange={setDeleting}
				onConfirm={() => remove.mutate(match.id)}
			/>
		</>
	)
}
