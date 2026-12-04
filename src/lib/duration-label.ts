export const durationLabel = (durationMs: number) =>
	durationMs < 60_000 ? "<1 min" : `${Math.round(durationMs / 60_000)} min`
