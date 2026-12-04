import { and, eq, lte, notExists, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import {
	entrant,
	match,
	matchPlayer,
	player,
	tournament,
	user,
} from "../db/schema"

type PurgeDeletedParams = { db: Db; now: number }

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export const purgeDeleted = async ({ db, now }: PurgeDeletedParams) => {
	const cutoff = now - RETENTION_MS
	const purged = await db.batch([
		db
			.delete(tournament)
			.where(lte(tournament.deletedAt, cutoff))
			.returning({ id: tournament.id }),
		db
			.delete(match)
			.where(lte(match.deletedAt, cutoff))
			.returning({ id: match.id }),
		db
			.delete(player)
			.where(
				and(
					lte(player.deletedAt, cutoff),
					notExists(
						db
							.select({ id: matchPlayer.matchId })
							.from(matchPlayer)
							.where(eq(matchPlayer.playerId, player.id)),
					),
					notExists(
						db
							.select({ id: entrant.id })
							.from(entrant)
							.where(
								or(
									eq(entrant.playerAId, player.id),
									eq(entrant.playerBId, player.id),
								),
							),
					),
					notExists(
						db
							.select({ id: user.id })
							.from(user)
							.where(eq(user.playerId, player.id)),
					),
				),
			)
			.returning({ id: player.id }),
	])
	return purged.reduce((total, rows) => total + rows.length, 0)
}
