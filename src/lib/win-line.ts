import { firstNames } from "./first-names"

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
	const names = firstNames(blueWon ? blue : orange)
	const high = Math.max(scoreBlue, scoreOrange)
	const low = Math.min(scoreBlue, scoreOrange)
	return `Vyhráli ${names} ${high}:${low}`
}
