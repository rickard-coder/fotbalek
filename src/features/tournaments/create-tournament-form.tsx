import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Dices, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { PlayerPicker } from "@/features/match-setup/player-picker"
import { usePlayers } from "@/features/match-setup/use-players"
import { api, failure } from "@/lib/api"
import type { Seat } from "@/lib/api-types"
import { TOURNAMENT_MODES } from "@/lib/modes"
import { useMe } from "@/lib/use-me"
import { formPairs, leavePair, shuffle, takePlace } from "./form-pairs"
import { FormatRadios } from "./format-radios"
import type { TournamentFormat } from "./tournament-formats"

type PlayerChipProps = { seat: Seat; onRemove: (seat: Seat) => void }

const PlayerChip = ({ seat, onRemove }: PlayerChipProps) => (
	<span className="inline-flex h-7 items-center gap-1 rounded-md bg-muted pr-1 pl-2.5 text-[13px] font-medium">
		{seat.name}
		<button
			type="button"
			aria-label={`Remove ${seat.name}`}
			className="flex size-[22px] items-center justify-center text-muted-foreground"
			onClick={() => onRemove(seat)}
		>
			<X className="size-3" aria-hidden="true" />
		</button>
	</span>
)

export const CreateTournamentForm = () => {
	const me = useMe()
	const players = usePlayers()
	const navigate = useNavigate()
	const queryClient = useQueryClient()
	const [name, setName] = useState("")
	const [mode, setMode] = useState<"1v1" | "2v2">("1v1")
	const [format, setFormat] = useState<TournamentFormat>("group_knockout")
	// Two places make a pair; null is a place its player left.
	const [places, setPlaces] = useState<(Seat | null)[]>([])
	const picked = places.filter((seat) => seat !== null)
	const pairs = formPairs({ items: places }).map((pair) =>
		pair.filter((seat) => seat !== null),
	)
	const doubles = mode === "2v2"
	const entrants = doubles
		? pairs.filter((pair) => pair.length === 2)
		: picked.map((seat) => [seat])
	const ready =
		name.trim() !== "" &&
		entrants.length >= 2 &&
		(!doubles || entrants.length === pairs.length)

	const create = useMutation({
		mutationFn: async () => {
			const response = await api.api.tournaments.$post({
				json: {
					name: name.trim(),
					format,
					mode,
					entrants: entrants.map((entrant) => ({
						players: entrant.map(({ id }) => id),
					})),
				},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ id }) => {
			await queryClient.invalidateQueries({ queryKey: ["tournaments"] })
			await navigate({ to: "/turnaje/$id", params: { id } })
		},
		onError: (error) => toast.error(error.message),
	})

	const add = (seat: Seat) =>
		setPlaces(doubles ? takePlace({ places, item: seat }) : [...picked, seat])

	const remove = (seat: Seat) =>
		setPlaces(
			doubles
				? leavePair({ places, item: seat })
				: picked.filter((held) => held !== seat),
		)

	if (me.isPending) return null
	if (!me.data) {
		return <SignInPrompt text="Sign in to create a tournament." />
	}

	return (
		<form
			className="flex flex-col gap-4"
			onSubmit={(event) => {
				event.preventDefault()
				create.mutate()
			}}
		>
			<h1 className="text-lg font-semibold">New tournament</h1>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="tournament-name">Name</Label>
				<Input
					id="tournament-name"
					maxLength={60}
					value={name}
					autoComplete="off"
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<span className="text-[13px] font-medium">Mode</span>
				<ModeToggle value={mode} modes={TOURNAMENT_MODES} onChange={setMode} />
			</div>
			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<span className="text-[13px] font-medium">
						{doubles ? "Pairs" : "Players"} · {entrants.length}
					</span>
					{doubles && picked.length > 2 && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setPlaces(shuffle({ items: picked }))}
						>
							<Dices />
							Draw pairs
						</Button>
					)}
				</div>
				{picked.length > 0 &&
					(doubles ? (
						<div className="flex flex-col gap-1.5">
							{pairs.map((pair) => (
								<div
									key={pair.map(({ id }) => id).join("-")}
									className="flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed p-1.5 data-[full=true]:border-solid"
									data-full={pair.length === 2}
								>
									{pair.map((seat) => (
										<PlayerChip key={seat.id} seat={seat} onRemove={remove} />
									))}
									{pair.length === 1 && (
										<span className="text-xs text-muted-foreground">
											needs a partner
										</span>
									)}
								</div>
							))}
						</div>
					) : (
						<div className="flex flex-wrap gap-1.5 rounded-lg border p-1.5">
							{picked.map((seat) => (
								<PlayerChip key={seat.id} seat={seat} onRemove={remove} />
							))}
						</div>
					))}
				<PlayerPicker
					label="Add player"
					value={null}
					players={players.data ?? []}
					takenIds={picked.map(({ id }) => id)}
					canAddPlayer
					several
					onChange={(seat) => seat && add(seat)}
				/>
			</div>
			<FormatRadios name="format" value={format} onChange={setFormat} />
			<Button
				type="submit"
				size="lg"
				className="h-11 font-semibold"
				disabled={!ready || create.isPending}
			>
				Create tournament
			</Button>
		</form>
	)
}
