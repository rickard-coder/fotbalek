const pad = (value: number) => String(value).padStart(2, "0")

// The playing time on the live screen: m:ss, and h:mm:ss from an hour on.
export const liveClock = (ms: number) => {
	const totalSeconds = Math.floor(ms / 1000)
	const seconds = pad(totalSeconds % 60)
	const totalMinutes = Math.floor(totalSeconds / 60)
	if (totalMinutes < 60) return `${totalMinutes}:${seconds}`
	return `${Math.floor(totalMinutes / 60)}:${pad(totalMinutes % 60)}:${seconds}`
}
