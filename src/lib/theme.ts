import { useCallback, useSyncExternalStore } from "react"

export type Theme = "light" | "dark"

const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

const readTheme = (): Theme =>
	document.documentElement.classList.contains("dark") ? "dark" : "light"

export const useTheme = () => {
	const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light")

	const toggle = useCallback(() => {
		const next: Theme = readTheme() === "dark" ? "light" : "dark"
		document.documentElement.classList.toggle("dark", next === "dark")
		localStorage.setItem("theme", next)
		for (const listener of listeners) listener()
	}, [])

	return { theme, toggle }
}
