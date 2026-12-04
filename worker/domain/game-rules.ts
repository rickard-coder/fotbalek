export const GOAL = 10

const LINEUPS = {
	"1v1": {
		size: 1,
		message: "V zápase 1 na 1 hraje za každý tým jeden hráč.",
	},
	"2v2": {
		size: 2,
		message: "V zápase 2 na 2 hrají za každý tým dva hráči.",
	},
}

const refuse = (message: string) => ({ ok: false, message }) as const

type CheckFinalScoreParams = { scoreBlue: number; scoreOrange: number }

export const checkFinalScore = ({
	scoreBlue,
	scoreOrange,
}: CheckFinalScoreParams) => {
	if (scoreBlue < 0 || scoreOrange < 0) {
		return refuse("Skóre nemůže být záporné.")
	}
	if (scoreBlue > GOAL || scoreOrange > GOAL) {
		return refuse("Skóre může být nejvýš 10.")
	}
	if (scoreBlue === GOAL && scoreOrange === GOAL) {
		return refuse("Oba týmy nemůžou mít 10.")
	}
	if (scoreBlue !== GOAL && scoreOrange !== GOAL) {
		return refuse("Hraje se do 10, jeden tým musí mít 10.")
	}
	return { ok: true, winner: scoreBlue === GOAL ? "blue" : "orange" } as const
}

type CheckLineupParams = {
	mode: "1v1" | "2v2"
	blue: string[]
	orange: string[]
}

export const checkLineup = ({ mode, blue, orange }: CheckLineupParams) => {
	const { size, message } = LINEUPS[mode]
	if (blue.length !== size || orange.length !== size) {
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
