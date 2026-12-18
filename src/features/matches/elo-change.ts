// A rounded ELO change as shown: "+16", "−16" with a true minus, or "±0".
export const eloChangeLabel = (change: number) => {
	if (change > 0) return `+${change}`
	if (change < 0) return `−${Math.abs(change)}`
	return "±0"
}

// Subtle: coloured text only, no fill.
export const eloChangeTone = (change: number) => {
	if (change > 0) return "text-green-700 dark:text-green-400"
	if (change < 0) return "text-red-700 dark:text-red-400"
	return "text-muted-foreground"
}
