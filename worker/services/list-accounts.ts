import { count, eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { passkey, player, user } from "../db/schema"

type ListAccountsParams = { db: Db }

export const listAccounts = async ({ db }: ListAccountsParams) => {
	const rows = await db
		.select({
			id: user.id,
			name: player.name,
			playerId: player.id,
			role: user.role,
			accessRemovedAt: user.accessRemovedAt,
			passkeyCount: count(passkey.id),
		})
		.from(user)
		.innerJoin(player, eq(player.id, user.playerId))
		.leftJoin(passkey, eq(passkey.userId, user.id))
		.groupBy(user.id)
	return rows
		.map((row) => ({
			...row,
			accessRemovedAt: row.accessRemovedAt?.getTime() ?? null,
		}))
		.toSorted((a, b) => a.name.localeCompare(b.name, "cs"))
}
