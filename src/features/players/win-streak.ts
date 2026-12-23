type Streak = { result: "W" | "L"; count: number } | null

export const winStreakLabel = (streak: Streak) =>
	streak?.result === "W" && streak.count >= 2
		? `${streak.count} wins in a row`
		: null
