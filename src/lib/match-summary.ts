import { firstNames } from "./first-names"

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
}: MatchSummaryParams) =>
	`${firstNames(blue)} ${scoreBlue}:${scoreOrange} ${firstNames(orange)}`
