import { computeRatingHistory, type FinishedMatch } from "../domain/elo"
import type { MatchMode } from "../domain/game-rules"

// The part of loadRanking() these read; every change comes from its cache, so
// an edited or undone match shows its new numbers.
type RatedLeague = {
	matches: FinishedMatch[]
	// matchId → playerId → the raw change, as computeRatings() gives it.
	deltas: Map<string, Map<string, number>>
}
type Ranking = { leagues: Record<MatchMode, RatedLeague> }
type RatedMatch = {
	id: string
	mode: MatchMode
	blue: string[]
	orange: string[]
}
type RatingChangeParams = { ranking: Ranking; match: RatedMatch }

// A shown change is whole points; "|| 0" keeps a −0.4 from showing as −0.
const shown = (rawDelta: number) => Math.round(rawDelta) || 0

const deltasOf = ({ ranking, match }: RatingChangeParams) =>
	ranking.leagues[match.mode].deltas.get(match.id)

// Teammates always move together, so one change per side; null for a match no
// league rated (live, deleted, or not of that mode).
export const matchRatingChange = (params: RatingChangeParams) => {
	const deltas = deltasOf(params)
	const { blue, orange } = params.match
	const blueDelta = deltas?.get(blue[0]!)
	const orangeDelta = deltas?.get(orange[0]!)
	if (blueDelta === undefined || orangeDelta === undefined) return null
	return { blue: shown(blueDelta), orange: shown(orangeDelta) }
}

// Each league's rating of every player right after each match, worked out
// once per cached ranking.
const afterByLeague = new WeakMap<
	RatedLeague,
	Map<string, Map<string, number>>
>()

const ratingsAfter = (league: RatedLeague) => {
	const known = afterByLeague.get(league)
	if (known) return known
	const after = new Map<string, Map<string, number>>()
	for (const point of computeRatingHistory({ matches: league.matches })) {
		const ratings = after.get(point.matchId) ?? new Map<string, number>()
		ratings.set(point.playerId, point.rating)
		after.set(point.matchId, ratings)
	}
	afterByLeague.set(league, after)
	return after
}

// Blue's players, then orange's, in the order given. "after" is the rounded
// rating right after the match, so it is the leaderboard's figure while nothing
// was played since; "before" is "after" less the shown change.
export const playerRatingChanges = (params: RatingChangeParams) => {
	const { ranking, match } = params
	const deltas = deltasOf(params)
	if (!deltas) return null
	const ratings = ratingsAfter(ranking.leagues[match.mode]).get(match.id)
	if (!ratings) return null
	const rows = [...match.blue, ...match.orange].map((playerId) => {
		const delta = deltas.get(playerId)
		const rating = ratings.get(playerId)
		if (delta === undefined || rating === undefined) return null
		const after = Math.round(rating)
		const change = shown(delta)
		return { playerId, before: after - change, after, change }
	})
	return rows.every((row) => row !== null) ? rows : null
}
