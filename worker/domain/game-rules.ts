export const GOAL = 10

export type MatchMode = "1v1" | "2v2" | "2v1"

const LINEUPS = {
	"1v1": {
		sizes: [1, 1],
		message: "A 1v1 match has one player per team.",
	},
	"2v2": {
		sizes: [2, 2],
		message: "A 2v2 match has two players per team.",
	},
	"2v1": {
		sizes: [1, 2],
		message: "A 2v1 match has one player against two.",
	},
} satisfies Record<MatchMode, { sizes: [number, number]; message: string }>

export const refuse = (message: string) => ({ ok: false, message }) as const

type Score = { scoreBlue: number; scoreOrange: number }

// First to 10, but only by 2 clear goals: 10:9 plays on, to 11:9 or 12:10.
export const WIN_BY = 2
// Past 10 a match runs until one side leads by 2; this only stops a typo.
export const MAX_SCORE = 99

// Whether the match is over at this score: no goal is played after it.
export const isWon = ({ scoreBlue, scoreOrange }: Score) =>
	Math.max(scoreBlue, scoreOrange) >= GOAL &&
	Math.abs(scoreBlue - scoreOrange) >= WIN_BY

type CheckFinalScoreParams = Score & {
	// The score already stored: an edit that keeps it is not checked again,
	// so a 10:9 from before the win-by-2 rule stays as it was played.
	stored?: Score
}

export const checkFinalScore = ({
	scoreBlue,
	scoreOrange,
	stored,
}: CheckFinalScoreParams) => {
	const winner = scoreBlue > scoreOrange ? "blue" : "orange"
	if (stored?.scoreBlue === scoreBlue && stored.scoreOrange === scoreOrange) {
		return { ok: true, winner } as const
	}
	if (scoreBlue < 0 || scoreOrange < 0) {
		return refuse("The score can't be negative.")
	}
	if (scoreBlue > MAX_SCORE || scoreOrange > MAX_SCORE) {
		return refuse(`The score can be at most ${MAX_SCORE}.`)
	}
	const high = Math.max(scoreBlue, scoreOrange)
	const lead = Math.abs(scoreBlue - scoreOrange)
	if (high < GOAL) {
		return refuse("The winner needs at least 10 goals.")
	}
	if (lead < WIN_BY) {
		return refuse("You have to win by 2 goals.")
	}
	// The goal that made it won was the last one, so past 10 the lead is exactly 2.
	if (high > GOAL && lead > WIN_BY) {
		return refuse(
			"Past 10, the match ends as soon as a team leads by 2, like 12:10.",
		)
	}
	return { ok: true, winner } as const
}

type CheckLineupParams = {
	mode: MatchMode
	blue: string[]
	orange: string[]
}

export const checkLineup = ({ mode, blue, orange }: CheckLineupParams) => {
	const { sizes, message } = LINEUPS[mode]
	const [smaller, larger] = [blue.length, orange.length].toSorted(
		(x, y) => x - y,
	)
	if (smaller !== sizes[0] || larger !== sizes[1]) {
		return refuse(message)
	}
	if (
		new Set(blue).size !== blue.length ||
		new Set(orange).size !== orange.length
	) {
		return refuse("A player can't be in a team twice.")
	}
	if (blue.some((id) => orange.includes(id))) {
		return refuse("A player can't play for both teams.")
	}
	return { ok: true } as const
}
