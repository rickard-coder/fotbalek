import { MATCH_MODES, type Mode } from "../../lib/modes"

const STORAGE_KEY = "match-mode"

// Nový zápas and Zapsat výsledek open on the mode played last on this device,
// and on 1 na 1 before the first match.
export const parseLastMode = (stored: string | null): Mode =>
	MATCH_MODES.find((mode) => mode === stored) ?? "1v1"

export const lastMode = () => parseLastMode(localStorage.getItem(STORAGE_KEY))

export const rememberMode = (mode: Mode) =>
	localStorage.setItem(STORAGE_KEY, mode)
