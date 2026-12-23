const clock = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	hour: "numeric",
	minute: "2-digit",
})

const MINUTE_MS = 60_000

type WhenLabelParams = { at: number; now: number }

export const whenLabel = ({ at, now }: WhenLabelParams) => {
	const minutes = Math.floor((now - at) / MINUTE_MS)
	if (minutes < 0) return clock.format(at)
	if (minutes < 1) return "just now"
	if (minutes < 60) return `${minutes} min ago`
	return clock.format(at)
}
