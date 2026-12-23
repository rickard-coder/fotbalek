export const GOAL = 10

export type MatchMode = "1v1" | "2v2" | "2v1"

const LINEUPS = {
	"1v1": {
		sizes: [1, 1],
		message: "V zápase 1 na 1 hraje za každý tým jeden hráč.",
	},
	"2v2": {
		sizes: [2, 2],
		message: "V zápase 2 na 2 hrají za každý tým dva hráči.",
	},
	"2v1": {
		sizes: [1, 2],
		message: "V zápase 2 na 1 hraje za jeden tým jeden hráč a za druhý dva.",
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
		return refuse("Skóre nemůže být záporné.")
	}
	if (scoreBlue > MAX_SCORE || scoreOrange > MAX_SCORE) {
		return refuse(`Skóre může být nejvýš ${MAX_SCORE}.`)
	}
	const high = Math.max(scoreBlue, scoreOrange)
	const lead = Math.abs(scoreBlue - scoreOrange)
	if (high < GOAL) {
		return refuse("Hraje se do 10, vítěz musí mít aspoň 10.")
	}
	if (lead < WIN_BY) {
		return refuse("Vyhrát se musí o 2 góly.")
	}
	// The goal that made it won was the last one, so past 10 the lead is exactly 2.
	if (high > GOAL && lead > WIN_BY) {
		return refuse(
			"Nad 10 se končí, jakmile jeden tým vede o 2 góly, třeba 12:10.",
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
		return refuse("Hráč nemůže být v jednom týmu dvakrát.")
	}
	if (blue.some((id) => orange.includes(id))) {
		return refuse("Hráč nemůže hrát za oba týmy.")
	}
	return { ok: true } as const
}
