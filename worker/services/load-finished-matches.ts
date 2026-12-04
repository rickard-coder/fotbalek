import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import type { FinishedMatch } from "../domain/elo"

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
				mode: match.mode,
				scoreBlue: match.scoreBlue,
				scoreOrange: match.scoreOrange,
				durationMs: match.durationMs,
			})
			.from(match)
			.where(isCounted),
		db
			.select({
				matchId: matchPlayer.matchId,
				side: matchPlayer.side,
				playerId: matchPlayer.playerId,
			})
			.from(matchPlayer)
			.innerJoin(match, eq(match.id, matchPlayer.matchId))
			.where(isCounted)
			.orderBy(matchPlayer.position),
	])
	const lineups = new Map(
		rows.map((row) => [
			row.id,
			{ blue: [] as string[], orange: [] as string[] },
		]),
	)
	for (const seat of seats) {
		lineups.get(seat.matchId)?.[seat.side].push(seat.playerId)
	}
	return rows.map((row) => ({
		...row,
		...lineups.get(row.id)!,
	})) satisfies FinishedMatch[]
}
