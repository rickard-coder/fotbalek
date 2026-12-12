import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftRight, Pencil, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { PositionedNames } from "@/components/positioned-names"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
	grownSide,
	hasPositions,
	idsOf,
	type Mode,
	type Slots,
	seatCount,
	slotsForMode,
} from "@/features/match-setup/slots"
import { TeamSlots } from "@/features/match-setup/team-slots"
import { usePlayers } from "@/features/match-setup/use-players"
import { api, failure } from "@/lib/api"
import type { MatchItem } from "@/lib/api-types"
import { dayLabel } from "@/lib/format"
import { fromLocalInput, toLocalInput } from "@/lib/local-datetime"
import { matchSummary } from "@/lib/match-summary"
import { MATCH_MODES } from "@/lib/modes"
import { winLine } from "@/lib/win-line"
import { checkFinalScore } from "../../../worker/domain/game-rules"
import { ROLES, type RoleSwap } from "../../../worker/domain/positions"
import { DeleteMatchDialog } from "./delete-match-dialog"
import { editMatchChanges, originalMinutes } from "./edit-match-changes"
import { formatMatchMeta } from "./format-match-meta"
import { checkFormSwaps, mirrorSwaps, pairSides, pairSwaps } from "./role-swaps"
import { RoleSwapsEditor } from "./role-swaps-editor"
import { ScoreStepper } from "./score-stepper"
import { useDeleteMatch } from "./use-delete-match"
import { useTournaments } from "./use-tournaments"

type EditMatchFormProps = { match: MatchItem }

const NO_TOURNAMENT = "none"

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
	const [roleSwaps, setRoleSwaps] = useState<RoleSwap[]>(match.roleSwaps)
	const [changing, setChanging] = useState<"blue" | "orange" | null>(null)
	const [playedAt, setPlayedAt] = useState(toLocalInput(match.playedAt))
	const [minutes, setMinutes] = useState(originalMinutes(match.durationMs))
	const [tournamentId, setTournamentId] = useState(
		match.tournamentId ?? NO_TOURNAMENT,
	)
	const [deleting, setDeleting] = useState(false)

	const chosenTournament =
		mode === "2v1" || tournamentId === NO_TOURNAMENT ? null : tournamentId
	const changes = editMatchChanges({
		match,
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
			toast.success("Uloženo. Žebříček a ELO jsou přepočítané.")
		},
		onError: async (error) => {
			toast.error(error.message)
			await queryClient.invalidateQueries({ queryKey: ["match", match.id] })
		},
	})

	const check = checkFinalScore({ scoreBlue, scoreOrange })
	const swapsCheck = checkFormSwaps({
		blue,
		orange,
		scoreBlue,
		scoreOrange,
		swaps: roleSwaps,
	})
	const taken = chosenIds(blue, orange)
	const lineupFull = taken.length === seatCount(mode)
	const validDate = !Number.isNaN(fromLocalInput(playedAt))
	const names = (slots: Slots) =>
		slots.flatMap((seat) => (seat ? [seat.name] : []))
	const unchanged = Object.keys(changes).length === 0

	const changeMode = (next: Mode) => {
		const resized = slotsForMode({ mode: next, blue, orange })
		setMode(next)
		setBlue(resized.blue)
		setOrange(resized.orange)
		setRoleSwaps(pairSwaps({ swaps: roleSwaps, ...resized }))
		setChanging(grownSide({ before: { blue, orange }, after: resized }))
	}

	const swap = () => {
		setBlue(orange)
		setOrange(blue)
		setScoreBlue(scoreOrange)
		setScoreOrange(scoreBlue)
		setRoleSwaps(mirrorSwaps(roleSwaps))
		setChanging(null)
	}

	const teamRow = (side: "blue" | "orange") => {
		const slots = side === "blue" ? blue : orange
		const setSlots = side === "blue" ? setBlue : setOrange
		// A side left as stored keeps the positions it had, none for an old match.
		const positioned =
			hasPositions(slots) &&
			(changes[side] !== undefined ||
				match[side].some((seat) => seat.role !== null))
		const seated = slots.flatMap((seat, index) =>
			seat ? [{ ...seat, role: positioned ? ROLES[index] : null }] : [],
		)
		return (
			<div className="flex flex-col gap-2 rounded-xl border p-3.5">
				<div className="flex items-center justify-between gap-2">
					<span className="truncate text-sm text-muted-foreground">
						{seated.length > 0 ? (
							<PositionedNames seats={seated} />
						) : (
							"Vyber hráče"
						)}
					</span>
					<Button
						variant="ghost"
						size="sm"
						aria-label={`Změnit hráče: ${side === "blue" ? "Modří" : "Oranžoví"}`}
						onClick={() => setChanging(changing === side ? null : side)}
					>
						<Pencil />
					</Button>
				</div>
				{changing === side && (
					<TeamSlots
						side={side}
						slots={slots}
						players={players.data ?? []}
						takenIds={taken}
						canAddPlayer={false}
						onChange={setSlots}
					/>
				)}
				<ScoreStepper
					side={side}
					score={side === "blue" ? scoreBlue : scoreOrange}
					onChange={side === "blue" ? setScoreBlue : setScoreOrange}
				/>
			</div>
		)
	}

	return (
		<>
			<h1 className="text-lg font-semibold">Upravit zápas</h1>
			<span className="text-[13px] text-muted-foreground">
				Odehráno{" "}
				{dayLabel({ ts: match.playedAt, now: Date.now() }).toLocaleLowerCase(
					"cs",
				)}{" "}
				v {formatMatchMeta(match)}
				{match.edited ? " · upraveno" : ""}
			</span>
			<ModeToggle value={mode} modes={MATCH_MODES} onChange={changeMode} />
			{teamRow("blue")}
			{teamRow("orange")}
			<div className="flex items-center justify-between gap-2">
				<span
					className={
						check.ok ? "text-sm text-foreground/80" : "text-sm text-destructive"
					}
				>
					{check.ok
						? winLine({
								blue: names(blue),
								orange: names(orange),
								scoreBlue,
								scoreOrange,
							})
						: check.message}
				</span>
				<Button variant="outline" size="sm" onClick={swap}>
					<ArrowLeftRight />
					Prohodit týmy
				</Button>
			</div>
			<RoleSwapsEditor
				sides={pairSides({ blue, orange })}
				swaps={roleSwaps}
				scoreBlue={scoreBlue}
				scoreOrange={scoreOrange}
				error={swapsCheck.ok ? null : swapsCheck.message}
				onChange={setRoleSwaps}
			/>
			<div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="played-at">Kdy se hrálo</Label>
					<Input
						id="played-at"
						type="datetime-local"
						value={playedAt}
						onChange={(event) => setPlayedAt(event.target.value)}
					/>
				</div>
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
			</div>
			{mode === "2v1" ? (
				<p className="text-[13px] text-muted-foreground">
					Zápas 2 na 1 nemůže být v turnaji.
				</p>
			) : (
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="tournament">Turnaj</Label>
					<Select value={tournamentId} onValueChange={setTournamentId}>
						<SelectTrigger id="tournament" className="w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NO_TOURNAMENT}>Bez turnaje</SelectItem>
							{(tournaments.data ?? []).map((listed) => (
								<SelectItem key={listed.id} value={listed.id}>
									{listed.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
			<div className="flex flex-col gap-2 pt-2">
				<Button
					className="h-11"
					disabled={
						!check.ok ||
						!swapsCheck.ok ||
						!lineupFull ||
						!validDate ||
						unchanged ||
						save.isPending
					}
					onClick={() => save.mutate()}
				>
					Uložit změny
				</Button>
				<Button
					variant="ghost"
					className="h-11 text-destructive"
					onClick={() => setDeleting(true)}
				>
					<Trash2 />
					Smazat zápas
				</Button>
			</div>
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
