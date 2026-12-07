export const MATCH_MODES = ["1v1", "2v2", "2v1"] as const
export const TOURNAMENT_MODES = ["1v1", "2v2"] as const

export type Mode = (typeof MATCH_MODES)[number]

const LABELS = {
	"1v1": "1 na 1",
	"2v2": "2 na 2",
	"2v1": "2 na 1",
} satisfies Record<Mode, string>

export const modeLabel = (mode: Mode) => LABELS[mode]
