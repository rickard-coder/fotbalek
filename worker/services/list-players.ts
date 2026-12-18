import { and, count, eq, gte, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer, player, user } from "../db/schema"
import { isVisiblePlayer } from "./check-player-name"

type ListPlayersParams = { db: Db }

const RECENT_MS = 30 * 24 * 60 * 60 * 1000

// Who played most in the last 30 days comes first, so the regulars top every
// player picker; everyone else follows in Czech order.
export const listPlayers = async ({ db }: ListPlayersParams) => {
	const recent = db
		.select({ playerId: matchPlayer.playerId, played: count().as("played") })
		.from(matchPlayer)
		.innerJoin(match, eq(match.id, matchPlayer.matchId))
		.where(
			and(isNull(match.deletedAt), gte(match.playedAt, Date.now() - RECENT_MS)),
		)
		.groupBy(matchPlayer.playerId)
		.as("recent")
	const rows = await db
		.select({
			id: player.id,
			name: player.name,
			version: player.version,
			accountId: user.id,
			played: recent.played,
		})
		.from(player)
		.leftJoin(user, eq(user.playerId, player.id))
		.leftJoin(recent, eq(recent.playerId, player.id))
		.where(isVisiblePlayer)
	return rows
		.toSorted(
			(a, b) =>
				(b.played ?? 0) - (a.played ?? 0) || a.name.localeCompare(b.name, "cs"),
		)
		.map(({ accountId, played, ...row }) => ({
			...row,
			hasAccount: accountId !== null,
		}))
}
