const monthFormat = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	month: "long",
})

// Months turn at midnight in Prague, like the app's days, wherever the phone is.
const pragueParts = new Intl.DateTimeFormat("en-US", {
	timeZone: "Europe/Prague",
	hourCycle: "h23",
	year: "numeric",
	month: "numeric",
	day: "numeric",
	hour: "numeric",
	minute: "numeric",
	second: "numeric",
})

// The Prague wall clock at an instant, read as if it were UTC.
const pragueWallClock = (ms: number) => {
	const parts = Object.fromEntries(
		pragueParts
			.formatToParts(ms)
			.map((part) => [part.type, Number(part.value)]),
	)
	return {
		year: parts.year!,
		month: parts.month! - 1,
		asUtc: Date.UTC(
			parts.year!,
			parts.month! - 1,
			parts.day!,
			parts.hour!,
			parts.minute!,
			parts.second!,
		),
	}
}

// Midnight on the 1st in Prague. Summer time never starts or ends on the 1st,
// so the offset at UTC midnight that day is the offset at Prague's midnight.
export const monthStart = (now: Date) => {
	const { year, month } = pragueWallClock(now.getTime())
	const utcMidnight = Date.UTC(year, month, 1)
	const offset = pragueWallClock(utcMidnight).asUtc - utcMidnight
	return utcMidnight - offset
}

export const monthName = (date: Date) => monthFormat.format(date)
