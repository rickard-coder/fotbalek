import type { TOURNAMENT_MODES } from "@/lib/modes"
import { plural } from "@/lib/plural"

export const FORMATS = [
	{ id: "round_robin", label: "Round robin", hint: null },
	{ id: "knockout", label: "Knockout", hint: null },
	{
		id: "group_knockout",
		label: "Group + knockout",
		hint: "The top four go to the bracket",
	},
] as const

export type TournamentFormat = (typeof FORMATS)[number]["id"]

export const formatLabel = (format: TournamentFormat) =>
	FORMATS.find(({ id }) => id === format)?.label ?? format

type EntrantCountParams = {
	mode: (typeof TOURNAMENT_MODES)[number]
	count: number
}

export const entrantCount = ({ mode, count }: EntrantCountParams) =>
	`${count} ${
		mode === "2v2"
			? plural({ count, one: "pair", other: "pairs" })
			: plural({ count, one: "player", other: "players" })
	}`
