import { sideNames } from "./first-names"

type WinLineParams = {
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
}

export const winLine = ({
	blue,
	orange,
	scoreBlue,
	scoreOrange,
}: WinLineParams) => {
	const blueWon = scoreBlue > scoreOrange
	const names = sideNames({ blue, orange })
	const high = Math.max(scoreBlue, scoreOrange)
	const low = Math.min(scoreBlue, scoreOrange)
	return `Vyhráli ${blueWon ? names.blue : names.orange} ${high}:${low}`
}
