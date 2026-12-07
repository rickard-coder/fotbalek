import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Dices, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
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
import { formPairs, shuffle } from "./form-pairs"
import { FormatRadios } from "./format-radios"
import type { TournamentFormat } from "./tournament-formats"

type PlayerChipProps = { seat: Seat; onRemove: (id: string) => void }

const PlayerChip = ({ seat, onRemove }: PlayerChipProps) => (
	<span className="inline-flex h-7 items-center gap-1 rounded-md bg-muted pr-1 pl-2.5 text-[13px] font-medium">
		{seat.name}
		<button
			type="button"
			aria-label={`Odebrat ${seat.name}`}
			className="flex size-[22px] items-center justify-center text-muted-foreground"
			onClick={() => onRemove(seat.id)}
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
	const [picked, setPicked] = useState<Seat[]>([])
	const pairs = formPairs({ items: picked })
	const doubles = mode === "2v2"
	const entrants = doubles
		? pairs.filter((pair) => pair.length === 2)
		: picked.map((seat) => [seat])
	const ready =
		name.trim() !== "" &&
		entrants.length >= 2 &&
		(!doubles || picked.length % 2 === 0)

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

	const remove = (id: string) =>
		setPicked(picked.filter((seat) => seat.id !== id))

	if (!me.data) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				{me.isPending ? "Načítám…" : "Turnaj může založit jen přihlášený."}
			</p>
		)
	}

	return (
		<form
			className="flex flex-col gap-4"
			onSubmit={(event) => {
				event.preventDefault()
				create.mutate()
			}}
		>
			<h1 className="text-lg font-semibold">Založit nový turnaj</h1>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="tournament-name">Název</Label>
				<Input
					id="tournament-name"
					maxLength={60}
					placeholder="např. Lednový pohár"
					value={name}
					autoComplete="off"
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<span className="text-[13px] font-medium">Hraje se</span>
				<ModeToggle value={mode} modes={TOURNAMENT_MODES} onChange={setMode} />
			</div>
			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<span className="text-[13px] font-medium">
						{doubles ? "Dvojice" : "Hráči"} · {entrants.length}
					</span>
					{doubles && picked.length > 2 && (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => setPicked(shuffle({ items: picked }))}
						>
							<Dices />
							Rozlosovat dvojice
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
											chybí partner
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
					label="Přidat hráče"
					value={null}
					players={players.data ?? []}
					takenIds={picked.map(({ id }) => id)}
					canAddPlayer
					onChange={(seat) => seat && setPicked([...picked, seat])}
				/>
				{doubles && (
					<p className="text-xs text-muted-foreground">
						Dvojice se skládají v pořadí, v jakém hráče přidáš.
					</p>
				)}
			</div>
			<FormatRadios name="format" value={format} onChange={setFormat} />
			<Button
				type="submit"
				size="lg"
				className="h-11 font-semibold"
				disabled={!ready || create.isPending}
			>
				Vytvořit turnaj
			</Button>
		</form>
	)
}
