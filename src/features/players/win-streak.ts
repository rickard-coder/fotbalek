type Streak = { result: "V" | "P"; count: number } | null

export const winStreakLabel = (streak: Streak) =>
	streak?.result === "V" && streak.count >= 2
		? `série ${streak.count} výher`
		: null
