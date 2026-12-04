type PlayingTimeMsParams = {
	segments: { startedAt: number; endedAt: number | null }[]
	now: number
}

export const playingTimeMs = ({ segments, now }: PlayingTimeMsParams) =>
	segments.reduce(
		(total, { startedAt, endedAt }) => total + (endedAt ?? now) - startedAt,
		0,
	)
