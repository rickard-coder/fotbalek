import { sideNames } from "./first-names"

type MatchSummaryParams = {
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
}

export const matchSummary = ({
	blue,
	orange,
	scoreBlue,
	scoreOrange,
}: MatchSummaryParams) => {
	const names = sideNames({ blue, orange })
	return `${names.blue} ${scoreBlue}:${scoreOrange} ${names.orange}`
}
