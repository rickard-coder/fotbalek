import type { MatchPlayerRow } from "../history/snapshots"

type SeatsOfParams = { matchId: string; blue: string[]; orange: string[] }

const SIDES = ["blue", "orange"] as const

export const seatsOf = ({ matchId, blue, orange }: SeatsOfParams) =>
	SIDES.flatMap((side) =>
		(side === "blue" ? blue : orange).map(
			(playerId, position) =>
				({
					matchId,
					side,
					position: position as 0 | 1,
					playerId,
				}) satisfies MatchPlayerRow,
		),
	)

export const lineupOf = (seats: MatchPlayerRow[]) => {
	const sideOf = (side: MatchPlayerRow["side"]) =>
		seats
			.filter((seat) => seat.side === side)
			.toSorted((a, b) => a.position - b.position)
			.map((seat) => seat.playerId)
	return { blue: sideOf("blue"), orange: sideOf("orange") }
}
