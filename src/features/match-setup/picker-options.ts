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
		...add,
		...filterPlayers({ players, typed }).map((player) => ({
			kind: "player" as const,
			player,
			disabled: takenIds.includes(player.id),
		})),
	]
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
	for (let step = 1; step <= count; step++) {
		const index = (((active + direction * step) % count) + count) % count
		if (!options[index].disabled) return index
	}
	return -1
}
