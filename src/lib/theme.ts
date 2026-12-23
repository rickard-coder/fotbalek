import { useCallback, useSyncExternalStore } from "react"

export type Theme = "light" | "dark"

// The browser's own bar around the page; public/theme.js sets it at the start.
const BAR: Record<Theme, string> = { light: "#ffffff", dark: "#09090b" }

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
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute("content", BAR[next])
		localStorage.setItem("theme", next)
		for (const listener of listeners) listener()
	}, [])

	return { theme, toggle }
}
