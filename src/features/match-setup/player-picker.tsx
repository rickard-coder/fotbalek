import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus, X } from "lucide-react"
import { type KeyboardEvent, useId, useState } from "react"
import { toast } from "sonner"
import { PlayerAvatar } from "@/components/player-avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api, failure } from "@/lib/api"
import type { PlayerListItem, Seat } from "@/lib/api-types"
import { initialsOf } from "@/lib/initials"
import { cn } from "@/lib/utils"
import { type PickerOption, pickerOptions, stepActive } from "./picker-options"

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
	const [active, setActive] = useState(-1)
	const listId = useId()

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

	const options = pickerOptions({ players, typed, takenIds, canAddPlayer })

	const choose = (option: PickerOption | undefined) => {
		if (!option || option.disabled) return
		if (option.kind === "add") {
			addPlayer.mutate(option.name)
			return
		}
		setTyped("")
		setOpen(false)
		setActive(-1)
		onChange({ id: option.player.id, name: option.player.name })
	}

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault()
			setOpen(true)
			setActive(
				stepActive({
					options,
					active,
					direction: event.key === "ArrowDown" ? 1 : -1,
				}),
			)
		} else if (event.key === "Enter" && open && active >= 0) {
			event.preventDefault()
			choose(options[active])
		} else if (event.key === "Escape" && open) {
			event.preventDefault()
			event.stopPropagation()
			setOpen(false)
			setActive(-1)
		}
	}

	const optionId = (index: number) => `${listId}-${index}`

	return (
		<div className="flex flex-col gap-1.5" data-picker-open={open}>
			<Input
				role="combobox"
				aria-label={label}
				aria-expanded={open}
				aria-controls={listId}
				aria-autocomplete="list"
				maxLength={40}
				aria-activedescendant={
					open && active >= 0 ? optionId(active) : undefined
				}
				placeholder="Hledat nebo přidat hráče"
				value={typed}
				autoComplete="off"
				onChange={(event) => {
					setTyped(event.target.value)
					setOpen(true)
					setActive(-1)
				}}
				onKeyDown={onKeyDown}
				onFocus={() => setOpen(true)}
				onClick={() => setOpen(true)}
				onBlur={() => setOpen(false)}
			/>
			<p
				role="status"
				className={
					open && options.length === 0
						? "px-2.5 py-2 text-sm text-muted-foreground"
						: "sr-only"
				}
			>
				{open && options.length === 0 ? "Nikdo takový tu není." : ""}
			</p>
			<div
				id={listId}
				role="listbox"
				aria-label={label}
				hidden={!open || options.length === 0}
				className="flex max-h-60 flex-col overflow-y-auto rounded-lg border bg-popover p-1 shadow-xs"
			>
				{options.map((option, index) => (
					// biome-ignore lint/a11y/useKeyWithClickEvents: keys are handled on the combobox input
					<div
						key={option.kind === "add" ? "add" : option.player.id}
						id={optionId(index)}
						role="option"
						aria-selected={index === active}
						aria-disabled={option.disabled}
						tabIndex={-1}
						className={cn(
							"flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-sm hover:bg-accent aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent",
							option.kind === "add" && "font-medium",
							index === active && "bg-accent",
						)}
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => choose(option)}
					>
						{option.kind === "add" ? (
							<>
								<Plus className="size-4" aria-hidden="true" />
								Přidat nového hráče „{option.name}“
							</>
						) : (
							option.player.name
						)}
					</div>
				))}
			</div>
		</div>
	)
}
