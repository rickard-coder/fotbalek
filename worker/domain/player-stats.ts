import {
	computeRatings,
	type FinishedMatch,
	inPlayOrder,
	START_RATING,
} from "./elo"

const FORM_LENGTH = 5
const HISTORY_LENGTH = 12
const MIN_OPPONENT_GAMES = 2

type Ratings = ReturnType<typeof computeRatings>

type GameOfParams = { playerId: string; match: FinishedMatch }

const gameOf = ({ playerId, match }: GameOfParams) => {
	const onBlue = match.blue.includes(playerId)
	const goalsFor = onBlue ? match.scoreBlue : match.scoreOrange
	const goalsAgainst = onBlue ? match.scoreOrange : match.scoreBlue
	return {
		match,
		won: goalsFor > goalsAgainst,
		goalsFor,
		goalsAgainst,
		teammates: (onBlue ? match.blue : match.orange).filter(
			(id) => id !== playerId,
		),
		opponents: onBlue ? match.orange : match.blue,
	}
}

type Game = ReturnType<typeof gameOf>

const sum = (values: number[]) => values.reduce((total, n) => total + n, 0)

type TallyParams = { games: Game[]; others: (game: Game) => string[] }

const tally = ({ games, others }: TallyParams) => {
	const rows = new Map<
		string,
		{ playerId: string; played: number; won: number }
	>()
	for (const game of games) {
		for (const playerId of others(game)) {
			const row = rows.get(playerId) ?? { playerId, played: 0, won: 0 }
			rows.set(playerId, {
				playerId,
				played: row.played + 1,
				won: row.won + (game.won ? 1 : 0),
			})
		}
	}
	return [...rows.values()]
}

const bestTeammate = (games: Game[]) =>
	tally({ games, others: (game) => game.teammates }).toSorted(
		(x, y) => y.won - x.won || y.played - x.played,
	)[0] ?? null

const toughestOpponent = (games: Game[]) => {
	const [toughest] = tally({ games, others: (game) => game.opponents })
		.filter((row) => row.played >= MIN_OPPONENT_GAMES && row.won < row.played)
		.toSorted(
			(x, y) => x.won / x.played - y.won / y.played || y.played - x.played,
		)
	return toughest
		? {
				playerId: toughest.playerId,
				won: toughest.won,
				lost: toughest.played - toughest.won,
			}
		: null
}

const resultOf = (game: Game) => (game.won ? ("V" as const) : ("P" as const))

const streakOf = (games: Game[]) => {
	const last = games.at(-1)
	if (!last) return null
	const result = resultOf(last)
	const broken = games.findLastIndex((game) => resultOf(game) !== result)
	return { result, count: games.length - 1 - broken }
}

type EloHistoryParams = { playerId: string; games: Game[] } & Ratings

const eloHistory = ({ playerId, games, ratings, deltas }: EloHistoryParams) => {
	let rating = ratings.get(playerId) ?? START_RATING
	const history: number[] = []
	for (const { match } of games.slice(-HISTORY_LENGTH).toReversed()) {
		history.unshift(rating)
		rating -= deltas.get(match.id)?.get(playerId) ?? 0
	}
	return history
}

type PlayerStatsParams = {
	playerId: string
	matches: FinishedMatch[]
} & Ratings

export const playerStats = ({
	playerId,
	matches,
	ratings,
	deltas,
}: PlayerStatsParams) => {
	const games = inPlayOrder(matches)
		.filter(
			(match) =>
				match.blue.includes(playerId) || match.orange.includes(playerId),
		)
		.map((match) => gameOf({ playerId, match }))
	const won = games.filter((game) => game.won).length
	const durations = games
		.map((game) => game.match.durationMs)
		.filter((ms) => ms !== null)
	const timed = durations.length > 0
	return {
		played: games.length,
		won,
		lost: games.length - won,
		goalsFor: sum(games.map((game) => game.goalsFor)),
		goalsAgainst: sum(games.map((game) => game.goalsAgainst)),
		winRate: games.length > 0 ? won / games.length : 0,
		form: games.slice(-FORM_LENGTH).map(resultOf),
		streak: streakOf(games),
		eloHistory: eloHistory({ playerId, games, ratings, deltas }),
		bestTeammate: bestTeammate(games),
		toughestOpponent: toughestOpponent(games),
		avgDurationMs: timed ? sum(durations) / durations.length : null,
		shortestMs: timed ? Math.min(...durations) : null,
		longestMs: timed ? Math.max(...durations) : null,
	}
}

export const isRanked = (match: Pick<FinishedMatch, "mode">) =>
	match.mode !== "2v1"

type HandicapRecordParams = { playerId: string; matches: FinishedMatch[] }

export const handicapRecord = ({ playerId, matches }: HandicapRecordParams) => {
	const games = matches
		.filter(
			(match) =>
				!isRanked(match) &&
				(match.blue.includes(playerId) || match.orange.includes(playerId)),
		)
		.map((match) => gameOf({ playerId, match }))
	if (games.length === 0) return null
	const won = games.filter((game) => game.won).length
	return { won, lost: games.length - won }
}

type LeaderboardParams = {
	players: { id: string; name: string }[]
	matches: FinishedMatch[]
}

export const leaderboard = ({ players, matches }: LeaderboardParams) => {
	const { ratings, deltas } = computeRatings({ matches })
	const byPlayer = new Map<string, FinishedMatch[]>()
	for (const match of inPlayOrder(matches)) {
		for (const playerId of [...match.blue, ...match.orange]) {
			const games = byPlayer.get(playerId) ?? []
			games.push(match)
			byPlayer.set(playerId, games)
		}
	}
	return players
		.map((player) => ({
			player,
			rating: ratings.get(player.id) ?? START_RATING,
			stats: playerStats({
				playerId: player.id,
				matches: byPlayer.get(player.id) ?? [],
				ratings,
				deltas,
			}),
		}))
		.filter(({ stats }) => stats.played > 0)
		.toSorted(
			(x, y) =>
				y.rating - x.rating || x.player.name.localeCompare(y.player.name, "cs"),
		)
		.map(({ player, rating, stats }) => ({
			playerId: player.id,
			rating,
			played: stats.played,
			won: stats.won,
			lost: stats.lost,
			form: stats.form,
		}))
}
