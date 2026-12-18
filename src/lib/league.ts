import { useCallback, useSyncExternalStore } from "react"
import { MATCH_MODES, type Mode, modeLabel } from "./modes"
import { plural } from "./plural"

const STORAGE_KEY = "league"
const DEFAULT_LEAGUE: Mode = "2v2"

// Every mounted league switch re-reads the stored pick when one of them changes it.
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export const parseLeague = (stored: string | null): Mode =>
	MATCH_MODES.find((mode) => mode === stored) ?? DEFAULT_LEAGUE

const readLeague = () => parseLeague(localStorage.getItem(STORAGE_KEY))

// The league picked last on Domů, Žebříček, ELO v čase or a profile, shared by all four.
export const useLeague = (): [Mode, (mode: Mode) => void] => {
	const league = useSyncExternalStore(
		subscribe,
		readLeague,
		() => DEFAULT_LEAGUE,
	)

	const setLeague = useCallback((mode: Mode) => {
		localStorage.setItem(STORAGE_KEY, mode)
		for (const listener of listeners) listener()
	}, [])

	return [league, setLeague]
}

type LeagueCaptionParams = { mode: Mode; matchCount: number }

export const leagueCaption = ({ mode, matchCount }: LeagueCaptionParams) =>
	`Jen ze zápasů ${modeLabel(mode)} · ${matchCount} ${plural({
		count: matchCount,
		one: "zápas",
		few: "zápasy",
		many: "zápasů",
	})}`
