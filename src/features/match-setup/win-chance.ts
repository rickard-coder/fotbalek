import { START_RATING, winChance } from "../../../worker/domain/elo"

type TeamChancesParams = {
	ratings: { playerId: string; rating: number }[]
	blue: string[]
	orange: string[]
}

// Whole percent that add up to 100. A player with no game in the league is
// missing from its ratings and counts as a new one.
export const teamChances = ({ ratings, blue, orange }: TeamChancesParams) => {
	const byId = new Map(ratings.map((row) => [row.playerId, row.rating]))
	const ratingsOf = (ids: string[]) =>
		ids.map((id) => byId.get(id) ?? START_RATING)
	const chanceBlue = Math.round(
		100 * winChance({ blue: ratingsOf(blue), orange: ratingsOf(orange) }),
	)
	return { blue: chanceBlue, orange: 100 - chanceBlue }
}
