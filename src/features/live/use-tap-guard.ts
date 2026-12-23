import { useEffect, useState } from "react"

const DOUBLE_TAP_MS = 1000

// True for the first second on screen, for something that comes up right where
// the last tap landed: a double tap would press it unseen.
export const useTapGuard = () => {
	const [guarded, setGuarded] = useState(true)

	useEffect(() => {
		const timer = setTimeout(() => setGuarded(false), DOUBLE_TAP_MS)
		return () => clearTimeout(timer)
	}, [])

	return guarded
}
