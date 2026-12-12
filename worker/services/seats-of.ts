import type { MatchMode } from "../domain/game-rules"
import { ROLES } from "../domain/positions"
import type { MatchPlayerRow } from "../history/snapshots"

type SeatsOfParams = {
	matchId: string
	mode: MatchMode
	blue: string[]
	orange: string[]
}

const SIDES = ["blue", "orange"] as const

// A pair in 2 na 2 / 2 na 1 comes as [Obrana, Útok]; a solo player covers every rod.
export const seatsOf = ({ matchId, mode, blue, orange }: SeatsOfParams) =>
	SIDES.flatMap((side) => {
		const team = side === "blue" ? blue : orange
		const hasRoles = mode !== "1v1" && team.length === 2
		return team.map(
			(playerId, position) =>
				({
					matchId,
					side,
					position: position as 0 | 1,
					playerId,
					role: hasRoles ? ROLES[position] : null,
				}) satisfies MatchPlayerRow,
		)
	})

export const lineupOf = (seats: MatchPlayerRow[]) => {
	const sideOf = (side: MatchPlayerRow["side"]) =>
		seats
			.filter((seat) => seat.side === side)
			.toSorted((a, b) => a.position - b.position)
			.map((seat) => seat.playerId)
	return { blue: sideOf("blue"), orange: sideOf("orange") }
}
