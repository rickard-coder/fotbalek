import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import type { PositionedMatch, Role } from "../domain/positions"

type LoadFinishedMatchesParams = { db: Db }

const isCounted = and(eq(match.status, "finished"), isNull(match.deletedAt))

export const loadFinishedMatches = async ({
	db,
}: LoadFinishedMatchesParams) => {
	const [rows, seats] = await db.batch([
		db
			.select({
				id: match.id,
				playedAt: match.playedAt,
				createdAt: match.createdAt,
				mode: match.mode,
				scoreBlue: match.scoreBlue,
				scoreOrange: match.scoreOrange,
				durationMs: match.durationMs,
				swaps: match.roleSwaps,
			})
			.from(match)
			.where(isCounted),
		db
			.select({
				matchId: matchPlayer.matchId,
				side: matchPlayer.side,
				playerId: matchPlayer.playerId,
				role: matchPlayer.role,
			})
			.from(matchPlayer)
			.innerJoin(match, eq(match.id, matchPlayer.matchId))
			.where(isCounted)
			.orderBy(matchPlayer.position),
	])
	const lineups = new Map(
		rows.map((row) => [
			row.id,
			{
				blue: [] as string[],
				orange: [] as string[],
				roles: {} as Record<string, Role>,
			},
		]),
	)
	for (const seat of seats) {
		const lineup = lineups.get(seat.matchId)
		if (!lineup) continue
		lineup[seat.side].push(seat.playerId)
		if (seat.role) lineup.roles[seat.playerId] = seat.role
	}
	return rows.map((row) => ({
		...row,
		...lineups.get(row.id)!,
	})) satisfies PositionedMatch[]
}
