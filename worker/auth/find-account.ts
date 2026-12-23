import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player, user } from "../db/schema"
import { Refusal } from "../refusal"

type FindAccountParams = { db: Db; userId: string }

export const findAccount = ({ db, userId }: FindAccountParams) =>
	db
		.select({
			id: user.id,
			name: player.name,
			playerId: player.id,
			role: user.role,
			accessRemovedAt: user.accessRemovedAt,
		})
		.from(user)
		.innerJoin(player, eq(player.id, user.playerId))
		.where(eq(user.id, userId))
		.get()

export const getAccount = async (params: FindAccountParams) => {
	const account = await findAccount(params)
	if (!account) throw new Refusal(404, "This account doesn't exist.")
	return account
}
