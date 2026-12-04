import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player, user } from "../db/schema"
import { isVisiblePlayer } from "./check-player-name"

type ListPlayersParams = { db: Db }

export const listPlayers = async ({ db }: ListPlayersParams) => {
	const rows = await db
		.select({
			id: player.id,
			name: player.name,
			version: player.version,
			accountId: user.id,
		})
		.from(player)
		.leftJoin(user, eq(user.playerId, player.id))
		.where(isVisiblePlayer)
	return rows
		.map(({ accountId, ...row }) => ({
			...row,
			hasAccount: accountId !== null,
		}))
		.toSorted((a, b) => a.name.localeCompare(b.name, "cs"))
}
