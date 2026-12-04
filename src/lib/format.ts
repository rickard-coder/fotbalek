const PRAGUE = "Europe/Prague"

const dayKey = new Intl.DateTimeFormat("en-CA", {
	timeZone: PRAGUE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
})

const dayName = new Intl.DateTimeFormat("cs-CZ", {
	timeZone: PRAGUE,
	weekday: "long",
	day: "numeric",
	month: "numeric",
})

const pragueDayNumber = (ms: number) => {
	const [year, month, day] = dayKey.format(ms).split("-").map(Number)
	return Date.UTC(year, month - 1, day) / 86_400_000
}

type DayLabelParams = { ts: number; now: number }

export const dayLabel = ({ ts, now }: DayLabelParams) => {
	const diff = pragueDayNumber(now) - pragueDayNumber(ts)
	if (diff === 0) return "Dnes"
	if (diff === 1) return "Včera"
	return dayName.format(ts)
}

export const formatClock = (ms: number) => {
	const totalSeconds = Math.floor(ms / 1000)
	const seconds = totalSeconds % 60
	return `${Math.floor(totalSeconds / 60)}:${String(seconds).padStart(2, "0")}`
}

export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)} %`

export const formatScore = (left: number, right: number) => `${left}:${right}`
