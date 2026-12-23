export const WIN_POINTS = 3

export type ResultMatch = {
	id: string
	blueEntrantId: string
	orangeEntrantId: string
	scoreBlue: number
	scoreOrange: number
}

type GoalsOfParams = { entrantId: string; match: ResultMatch }

const goalsOf = ({ entrantId, match }: GoalsOfParams) => {
	if (match.blueEntrantId === entrantId) {
		return { scored: match.scoreBlue, conceded: match.scoreOrange }
	}
	if (match.orangeEntrantId === entrantId) {
		return { scored: match.scoreOrange, conceded: match.scoreBlue }
	}
	return null
}

type StandingsParams = {
	entrants: { id: string; name: string }[]
	matches: ResultMatch[]
}

type Standing = {
	entrantId: string
	played: number
	won: number
	lost: number
	goalsFor: number
	goalsAgainst: number
	diff: number
	points: number
}

const byResults = (x: Standing, y: Standing) =>
	y.points - x.points || y.diff - x.diff || y.goalsFor - x.goalsFor

// Whoever is first by results; nobody when only the name decides.
export const leaderOf = ([first, second]: Standing[]) =>
	first && (!second || byResults(first, second) < 0) ? first.entrantId : null

export const standings = ({ entrants, matches }: StandingsParams) =>
	entrants
		.map(({ id, name }) => {
			const games = matches
				.map((match) => goalsOf({ entrantId: id, match }))
				.filter((game) => game !== null)
			const won = games.filter((game) => game.scored > game.conceded).length
			const goalsFor = games.reduce((total, game) => total + game.scored, 0)
			const goalsAgainst = games.reduce(
				(total, game) => total + game.conceded,
				0,
			)
			return {
				name,
				row: {
					entrantId: id,
					played: games.length,
					won,
					lost: games.length - won,
					goalsFor,
					goalsAgainst,
					diff: goalsFor - goalsAgainst,
					points: won * WIN_POINTS,
				},
			}
		})
		.toSorted(
			(x, y) => byResults(x.row, y.row) || x.name.localeCompare(y.name, "cs"),
		)
		.map(({ row }) => row)
