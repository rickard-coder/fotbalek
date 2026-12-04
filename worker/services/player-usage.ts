import { and, eq, isNull, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, match, matchPlayer, tournament, user } from "../db/schema"

type PlayerUsageParams = { db: Db; playerId: string }

export const IN_PLAY = "Hráč je v rozehraném zápase nebo v turnaji."

export const playerUsage = async ({ db, playerId }: PlayerUsageParams) => {
	const [matches, entered, account] = await db.batch([
		db
			.selectDistinct({ status: match.status })
			.from(matchPlayer)
			.innerJoin(match, eq(match.id, matchPlayer.matchId))
			.where(and(eq(matchPlayer.playerId, playerId), isNull(match.deletedAt))),
		db
			.select({ id: entrant.id })
			.from(entrant)
			.innerJoin(tournament, eq(tournament.id, entrant.tournamentId))
			.where(
				and(
					or(eq(entrant.playerAId, playerId), eq(entrant.playerBId, playerId)),
					isNull(tournament.deletedAt),
				),
			)
			.limit(1),
		db
			.select({ id: user.id })
			.from(user)
			.where(eq(user.playerId, playerId))
			.limit(1),
	])
	const statuses = matches.map((row) => row.status)
	return {
		inPlay:
			statuses.some((status) => status !== "finished") || entered.length > 0,
		hasPlayed: statuses.includes("finished"),
		hasAccount: account.length > 0,
	}
}
