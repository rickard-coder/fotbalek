export const MATCH_MODES = ["1v1", "2v2", "2v1"] as const
export const TOURNAMENT_MODES = ["1v1", "2v2"] as const

export type Mode = (typeof MATCH_MODES)[number]

// A mode is shown the way it is written.
export const modeLabel = (mode: Mode): string => mode
