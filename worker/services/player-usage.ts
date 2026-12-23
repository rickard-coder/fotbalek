import { and, eq, inArray, isNull, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, match, matchPlayer, tournament, user } from "../db/schema"
import { loadTournaments } from "./load-tournament"

type PlayerUsageParams = { db: Db; playerId: string }

export const IN_PLAY = "This player is in an unfinished match or tournament."

export const playerUsage = async ({ db, playerId }: PlayerUsageParams) => {
	const [matches, entered, account] = await db.batch([
		db
			.selectDistinct({ status: match.status })
			.from(matchPlayer)
			.innerJoin(match, eq(match.id, matchPlayer.matchId))
			.where(and(eq(matchPlayer.playerId, playerId), isNull(match.deletedAt))),
		db
			.selectDistinct({ id: entrant.tournamentId })
			.from(entrant)
			.where(
				or(eq(entrant.playerAId, playerId), eq(entrant.playerBId, playerId)),
			),
		db
			.select({ id: user.id })
			.from(user)
			.where(eq(user.playerId, playerId))
			.limit(1),
	])
	const statuses = matches.map((row) => row.status)
	const tournaments =
		entered.length === 0
			? []
			: await loadTournaments({
					db,
					which: inArray(
						tournament.id,
						entered.map(({ id }) => id),
					),
				})
	return {
		inPlay:
			statuses.some((status) => status !== "finished") ||
			tournaments.some(({ progress }) => !progress.finished),
		hasPlayed: statuses.includes("finished"),
		hasAccount: account.length > 0,
	}
}
