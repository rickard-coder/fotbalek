import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { PlayerAvatar } from "@/components/player-avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api, failure } from "@/lib/api"
import type { PlayerListItem, Seat } from "@/lib/api-types"
import { initialsOf } from "@/lib/initials"
import { filterPlayers, hasPlayerNamed } from "./name-filter"

type PlayerPickerProps = {
	label: string
	value: Seat | null
	players: PlayerListItem[]
	takenIds: string[]
	canAddPlayer: boolean
	onChange: (seat: Seat | null) => void
}

export const PlayerPicker = ({
	label,
	value,
	players,
	takenIds,
	canAddPlayer,
	onChange,
}: PlayerPickerProps) => {
	const queryClient = useQueryClient()
	const [typed, setTyped] = useState("")
	const [open, setOpen] = useState(false)

	const addPlayer = useMutation({
		mutationFn: async (name: string) => {
			const response = await api.api.players.$post({ json: { name } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (created) => {
			await queryClient.invalidateQueries({ queryKey: ["players"] })
			setTyped("")
			setOpen(false)
			onChange({ id: created.id, name: created.name })
		},
		onError: (error) => toast.error(error.message),
	})

	if (value) {
		return (
			<div className="flex min-h-12 items-center gap-2.5 rounded-lg border px-3 py-1.5">
				<PlayerAvatar initials={initialsOf(value.name)} />
				<span className="min-w-0 flex-1 truncate text-sm font-medium">
					{value.name}
				</span>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label={`Odebrat hráče ${value.name}`}
					onClick={() => onChange(null)}
				>
					<X />
				</Button>
			</div>
		)
	}

	const trimmed = typed.trim()
	const matches = filterPlayers({ players, typed })
	const showAdd =
		canAddPlayer && trimmed !== "" && !hasPlayerNamed({ players, typed })

	return (
		<div className="flex flex-col gap-1.5">
			<Input
				aria-label={label}
				placeholder="Hledat nebo přidat hráče"
				value={typed}
				autoComplete="off"
				onChange={(event) => setTyped(event.target.value)}
				onFocus={() => setOpen(true)}
				onBlur={() => setOpen(false)}
			/>
			{open && (
				<div
					role="listbox"
					aria-label={label}
					className="flex max-h-60 flex-col overflow-y-auto rounded-lg border bg-popover p-1 shadow-xs"
				>
					{showAdd && (
						<button
							type="button"
							className="flex min-h-10 items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium hover:bg-accent"
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => addPlayer.mutate(trimmed)}
						>
							<Plus className="size-4" aria-hidden="true" />
							Přidat nového hráče „{trimmed}“
						</button>
					)}
					{matches.length === 0 && !showAdd && (
						<p className="px-2.5 py-2 text-sm text-muted-foreground">
							Nikdo takový tu není.
						</p>
					)}
					{matches.map((player) => (
						<button
							key={player.id}
							type="button"
							role="option"
							aria-selected={false}
							disabled={takenIds.includes(player.id)}
							className="flex min-h-10 items-center rounded-md px-2.5 text-left text-sm hover:bg-accent disabled:opacity-40 disabled:hover:bg-transparent"
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => {
								setTyped("")
								setOpen(false)
								onChange({ id: player.id, name: player.name })
							}}
						>
							{player.name}
						</button>
					))}
				</div>
			)}
		</div>
	)
}
