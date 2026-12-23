type RatingPoint = {
	playerId: string
	matchId: string
	playedAt: number
	rating: number
}

type LatestRatingsParams = {
	players: { playerId: string; name: string }[]
	points: RatingPoint[]
	wanted: string[] | undefined
	last: number
}

// The whole history is one row per player and match, far too long to read at
// once, so each player gets only the end of their own line.
export const latestRatings = ({
	players,
	points,
	wanted,
	last,
}: LatestRatingsParams) =>
	players
		.filter(({ playerId }) => !wanted || wanted.includes(playerId))
		.map((player) => {
			const own = points.filter(({ playerId }) => playerId === player.playerId)
			return {
				...player,
				matchCount: own.length,
				points: own.slice(-last).map(({ matchId, playedAt, rating }) => ({
					matchId,
					playedAt,
					rating,
				})),
			}
		})
