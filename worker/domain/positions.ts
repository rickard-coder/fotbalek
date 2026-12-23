import { computeRatings, type FinishedMatch, START_RATING } from "./elo"

export const ROLES = ["defense", "attack"] as const

export type Role = (typeof ROLES)[number]
export type Side = "blue" | "orange"

// That side's two players swapped positions when the score was scoreBlue:scoreOrange.
export type RoleSwap = { side: Side; scoreBlue: number; scoreOrange: number }

export type PositionedMatch = FinishedMatch & {
	// The starting position of each player; players without one are absent.
	roles: Record<string, Role>
	// Swap points in the order they happened.
	swaps: RoleSwap[]
}

export const otherRole = (role: Role): Role =>
	role === "defense" ? "attack" : "defense"

type SwapCountParams = { swaps: RoleSwap[]; side: Side }

export const swapCount = ({ swaps, side }: SwapCountParams) =>
	swaps.filter((swap) => swap.side === side).length

type CurrentRoleParams = { role: Role; side: Side; swaps: RoleSwap[] }

// The position a player holds now: their starting one, flipped once per swap of their side.
export const currentRole = ({ role, side, swaps }: CurrentRoleParams) =>
	swapCount({ swaps, side }) % 2 === 0 ? role : otherRole(role)

export type Stretch = {
	goalsBlue: number
	goalsOrange: number
	// The position each player with one held during this stretch.
	roles: Record<string, Role>
}

type StretchesOfParams = { match: PositionedMatch }

// The match cut at its swap points: one stretch per swap plus the last one up
// to the final score. A stretch may have no goals (a swap at 0:0, two swaps at
// the same score).
export const stretchesOf = ({ match }: StretchesOfParams): Stretch[] => {
	const teamOf = (side: Side) => (side === "blue" ? match.blue : match.orange)
	const stretches: Stretch[] = []
	let roles = { ...match.roles }
	let from = { blue: 0, orange: 0 }
	for (const swap of match.swaps) {
		const swapped = teamOf(swap.side).filter((id) => Object.hasOwn(roles, id))
		if (swapped.length === 0) continue
		// Valid swaps never need this; it keeps every stretch's goals ≥ 0.
		const to = {
			blue: Math.max(from.blue, Math.min(swap.scoreBlue, match.scoreBlue)),
			orange: Math.max(
				from.orange,
				Math.min(swap.scoreOrange, match.scoreOrange),
			),
		}
		stretches.push({
			goalsBlue: to.blue - from.blue,
			goalsOrange: to.orange - from.orange,
			roles,
		})
		roles = {
			...roles,
			...Object.fromEntries(swapped.map((id) => [id, otherRole(roles[id])])),
		}
		from = to
	}
	return [
		...stretches,
		{
			goalsBlue: match.scoreBlue - from.blue,
			goalsOrange: match.scoreOrange - from.orange,
			roles,
		},
	]
}

type MatchRoleOfParams = { playerId: string; match: PositionedMatch }

// The position held for more of the match's goals (both sides' count); a tie
// goes to the starting one. Null when the player had no position.
export const matchRoleOf = ({
	playerId,
	match,
}: MatchRoleOfParams): Role | null => {
	if (!Object.hasOwn(match.roles, playerId)) return null
	const stretches = stretchesOf({ match })
	const goalsIn = (role: Role) =>
		stretches
			.filter((stretch) => stretch.roles[playerId] === role)
			.reduce(
				(total, stretch) => total + stretch.goalsBlue + stretch.goalsOrange,
				0,
			)
	const defense = goalsIn("defense")
	const attack = goalsIn("attack")
	if (defense === attack) return match.roles[playerId]
	return defense > attack ? "defense" : "attack"
}

export type PositionLine = {
	played: number
	won: number
	lost: number
	goalsFor: number
	goalsAgainst: number
}

const NO_GAMES: PositionLine = {
	played: 0,
	won: 0,
	lost: 0,
	goalsFor: 0,
	goalsAgainst: 0,
}

const addLines = (x: PositionLine, y: PositionLine): PositionLine => ({
	played: x.played + y.played,
	won: x.won + y.won,
	lost: x.lost + y.lost,
	goalsFor: x.goalsFor + y.goalsFor,
	goalsAgainst: x.goalsAgainst + y.goalsAgainst,
})

export type PositionStats = { defense: PositionLine; attack: PositionLine }

type PositionStatsParams = { playerId: string; matches: PositionedMatch[] }

// Games count under the match's position; goals under the position held when
// they were scored. Only 2 na 2 matches count.
export const positionStats = ({
	playerId,
	matches,
}: PositionStatsParams): PositionStats | null => {
	const entries = matches.flatMap((match) => {
		const role = match.mode === "2v2" ? matchRoleOf({ playerId, match }) : null
		if (!role) return []
		const onBlue = match.blue.includes(playerId)
		const won = onBlue
			? match.scoreBlue > match.scoreOrange
			: match.scoreOrange > match.scoreBlue
		const game = {
			role,
			line: { ...NO_GAMES, played: 1, won: won ? 1 : 0, lost: won ? 0 : 1 },
		}
		const goals = stretchesOf({ match }).map((stretch) => ({
			role: stretch.roles[playerId],
			line: {
				...NO_GAMES,
				goalsFor: onBlue ? stretch.goalsBlue : stretch.goalsOrange,
				goalsAgainst: onBlue ? stretch.goalsOrange : stretch.goalsBlue,
			},
		}))
		return [game, ...goals]
	})
	if (entries.length === 0) return null
	const lineOf = (role: Role) =>
		entries
			.filter((entry) => entry.role === role)
			.map((entry) => entry.line)
			.reduce(addLines, NO_GAMES)
	return { defense: lineOf("defense"), attack: lineOf("attack") }
}

type Seat = { playerId: string; role: Role }

type PositionPairParams = { team: string[]; match: PositionedMatch }

// The team's two players with their match positions, or null unless it is
// exactly one Defense and one Attack.
const positionPair = ({ team, match }: PositionPairParams) => {
	const seats = team.flatMap((playerId): Seat[] => {
		const role = matchRoleOf({ playerId, match })
		return role ? [{ playerId, role }] : []
	})
	const [first, second] = seats
	return team.length === 2 && seats.length === 2 && first.role !== second.role
		? seats
		: null
}

const keyOf = ({ playerId, role }: Seat) => `${playerId}:${role}`

export type PositionRating = { rating: number; played: number }

type ComputePositionRatingsParams = { matches: PositionedMatch[] }

// The overall ELO run on "playerId:role" players, over 2 na 2 matches where
// all four players have a position.
export const computePositionRatings = ({
	matches,
}: ComputePositionRatingsParams): Record<Role, Map<string, PositionRating>> => {
	const rated = matches.flatMap((match) => {
		if (match.mode !== "2v2") return []
		const blue = positionPair({ team: match.blue, match })
		const orange = positionPair({ team: match.orange, match })
		return blue && orange ? [{ match, blue, orange }] : []
	})
	const { ratings } = computeRatings({
		matches: rated.map(({ match, blue, orange }) => ({
			...match,
			blue: blue.map(keyOf),
			orange: orange.map(keyOf),
		})),
	})
	const seats = rated.flatMap(({ blue, orange }) => [...blue, ...orange])
	const ratingsIn = (role: Role) => {
		const played = new Map<string, number>()
		for (const seat of seats.filter((seat) => seat.role === role)) {
			played.set(seat.playerId, (played.get(seat.playerId) ?? 0) + 1)
		}
		return new Map(
			[...played].map(([playerId, count]) => [
				playerId,
				{
					rating: ratings.get(keyOf({ playerId, role })) ?? START_RATING,
					played: count,
				},
			]),
		)
	}
	return { defense: ratingsIn("defense"), attack: ratingsIn("attack") }
}
