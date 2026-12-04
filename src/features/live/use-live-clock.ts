import { useEffect, useState } from "react"

type UseLiveClockParams = {
	playingTimeMs: number
	running: boolean
	fetchedAt: number
}

export const useLiveClock = ({
	playingTimeMs,
	running,
	fetchedAt,
}: UseLiveClockParams) => {
	const [now, setNow] = useState(Date.now())

	useEffect(() => {
		if (!running) return
		setNow(Date.now())
		const timer = setInterval(() => setNow(Date.now()), 1000)
		return () => clearInterval(timer)
	}, [running])

	return running ? playingTimeMs + Math.max(0, now - fetchedAt) : playingTimeMs
}
