import type { PlayerListItem } from "@/lib/api-types"
import { filterPlayers, hasPlayerNamed } from "./name-filter"

export type PickerOption =
	| { kind: "add"; name: string; disabled: false }
	| { kind: "player"; player: PlayerListItem; disabled: boolean }

type PickerOptionsParams = {
	players: PlayerListItem[]
	typed: string
	takenIds: string[]
	canAddPlayer: boolean
}

export const pickerOptions = ({
	players,
	typed,
	takenIds,
	canAddPlayer,
}: PickerOptionsParams): PickerOption[] => {
	const name = typed.trim()
	const add: PickerOption[] =
		canAddPlayer && name !== "" && !hasPlayerNamed({ players, typed })
			? [{ kind: "add", name, disabled: false }]
			: []
	return [
		...filterPlayers({ players, typed }).map((player) => ({
			kind: "player" as const,
			player,
			disabled: takenIds.includes(player.id),
		})),
		...add,
	]
}

type OnlyOptionParams = { options: PickerOption[] }

// What Enter picks with nothing highlighted: the one player who fits, or the new
// name when nobody does. With more to choose from it picks nothing.
export const onlyOption = ({ options }: OnlyOptionParams) => {
	const players = options.filter(({ kind }) => kind === "player")
	if (players.length === 0) return options[0]
	const free = players.filter(({ disabled }) => !disabled)
	return free.length === 1 ? free[0] : undefined
}

type StepActiveParams = {
	options: { disabled: boolean }[]
	active: number
	direction: 1 | -1
}

export const stepActive = ({
	options,
	active,
	direction,
}: StepActiveParams) => {
	const count = options.length
	const from = active < 0 && direction === -1 ? count : active
	for (let step = 1; step <= count; step++) {
		const index = (((from + direction * step) % count) + count) % count
		if (!options[index].disabled) return index
	}
	return -1
}
