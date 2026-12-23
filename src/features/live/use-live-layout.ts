import { useSyncExternalStore } from "react"

export type LiveLayout = "tall" | "compact" | "sideBySide"

// Where full panels would push the second goal button off the screen. Up to
// 768 px the bottom menu takes its share too.
const LOW = "(max-height: 719px), (max-height: 779px) and (max-width: 767px)"
// A phone on its side has no height for one team above the other.
const LYING = "(max-height: 519px) and (min-width: 560px)"

const subscribe = (listener: () => void) => {
	window.addEventListener("resize", listener)
	return () => window.removeEventListener("resize", listener)
}

const readLayout = (): LiveLayout => {
	if (window.matchMedia(LYING).matches) return "sideBySide"
	return window.matchMedia(LOW).matches ? "compact" : "tall"
}

export const useLiveLayout = () => useSyncExternalStore(subscribe, readLayout)
