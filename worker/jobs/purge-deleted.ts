import { and, eq, inArray, lt, lte, notExists, or, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import {
	agent,
	entrant,
	match,
	matchPlayer,
	player,
	tournament,
	user,
	verification,
} from "../db/schema"

type PurgeDeletedParams = { db: Db; now: number }

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export const purgeDeleted = async ({ db, now }: PurgeDeletedParams) => {
	const cutoff = now - RETENTION_MS
	const expired = lte(tournament.deletedAt, cutoff)
	const [, tournaments, matches, players, challenges, agents] = await db.batch([
		// The version bump stops an older change of the match from restoring the purged tournament.
		db
			.update(match)
			.set({
				tournamentId: null,
				stage: null,
				bracketRound: null,
				bracketSlot: null,
				blueEntrantId: null,
				orangeEntrantId: null,
				updatedAt: now,
				version: sql`${match.version} + 1`,
			})
			.where(
				inArray(
					match.tournamentId,
					db.select({ id: tournament.id }).from(tournament).where(expired),
				),
			),
		db.delete(tournament).where(expired).returning({ id: tournament.id }),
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
		// Every passkey sign-in attempt leaves a challenge behind.
		db
			.delete(verification)
			.where(lt(verification.expiresAt, new Date(now)))
			.returning({ id: verification.id }),
		db
			.delete(agent)
			.where(lt(agent.expiresAt, now))
			.returning({ id: agent.id }),
	])
	return (
		tournaments.length +
		matches.length +
		players.length +
		challenges.length +
		agents.length
	)
}
