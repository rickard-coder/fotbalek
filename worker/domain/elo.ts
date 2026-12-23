import type { MatchMode } from "./game-rules"

export const START_RATING = 1000
export const K = 32

export type FinishedMatch = {
	id: string
	playedAt: number
	// When it was logged; orders matches logged with the same time.
	createdAt: number
	mode: MatchMode
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
	durationMs: number | null
}

export const inPlayOrder = <Match extends FinishedMatch>(matches: Match[]) =>
	matches.toSorted(
		(x, y) =>
			x.playedAt - y.playedAt ||
			x.createdAt - y.createdAt ||
			x.id.localeCompare(y.id),
	)

type ComputeRatingsParams = { matches: FinishedMatch[] }

export const computeRatings = ({ matches }: ComputeRatingsParams) => {
	const ratings = new Map<string, number>()
	const deltas = new Map<string, Map<string, number>>()
	const ratingOf = (playerId: string) => ratings.get(playerId) ?? START_RATING
	const teamRating = (team: string[]) =>
		team.reduce((total, playerId) => total + ratingOf(playerId), 0) /
		team.length

	for (const match of inPlayOrder(matches)) {
		const [winners, losers] =
			match.scoreBlue > match.scoreOrange
				? [match.blue, match.orange]
				: [match.orange, match.blue]
		const expected =
			1 / (1 + 10 ** ((teamRating(losers) - teamRating(winners)) / 400))
		// A bigger win moves more: by 2 (10:8, 12:10) gives ×1.10, 10:5 ×1.79,
		// 10:0 ×2.40; a 10:9 from before the win-by-2 rule ×0.69.
		const margin = Math.log(Math.abs(match.scoreBlue - match.scoreOrange) + 1)
		const delta = K * margin * (1 - expected)
		const matchDeltas = new Map([
			...winners.map((playerId) => [playerId, delta] as const),
			...losers.map((playerId) => [playerId, -delta] as const),
		])
		for (const [playerId, change] of matchDeltas) {
			ratings.set(playerId, ratingOf(playerId) + change)
		}
		deltas.set(match.id, matchDeltas)
	}

	return { ratings, deltas }
}

type WinChanceParams = { blue: number[]; orange: number[] }

const average = (ratings: number[]) =>
	ratings.reduce((total, rating) => total + rating, 0) / ratings.length

// Blue's chance to win, 0 to 1: the same expectation a finished match is rated by.
export const winChance = ({ blue, orange }: WinChanceParams) =>
	1 / (1 + 10 ** ((average(orange) - average(blue)) / 400))

export type EloPoint = {
	playerId: string
	matchId: string
	playedAt: number
	rating: number
}

export const computeRatingHistory = ({
	matches,
}: ComputeRatingsParams): EloPoint[] => {
	const { deltas } = computeRatings({ matches })
	const ratings = new Map<string, number>()
	const history: EloPoint[] = []
	for (const match of inPlayOrder(matches)) {
		const matchDeltas = deltas.get(match.id)
		if (!matchDeltas) continue
		for (const [playerId, change] of matchDeltas) {
			const rating = (ratings.get(playerId) ?? START_RATING) + change
			ratings.set(playerId, rating)
			history.push({
				playerId,
				matchId: match.id,
				playedAt: match.playedAt,
				rating,
			})
		}
	}
	return history
}
