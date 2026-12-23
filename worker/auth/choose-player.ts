import { and, eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player, user } from "../db/schema"
import { nameKey } from "../domain/name-key"
import { Refusal } from "../refusal"
import { checkPlayerName, isVisiblePlayer } from "../services/check-player-name"

type ChoosePlayerParams = {
	db: Db
	playerId?: string
	newPlayerName?: string
}
type PickPlayerParams = { db: Db; playerId: string }
type NewPlayerParams = { db: Db; name: string }

export const PLAYER_HAS_ACCOUNT = "This player already has an account."

const pickPlayer = async ({ db, playerId }: PickPlayerParams) => {
	const picked = await db
		.select({ id: player.id, name: player.name, accountId: user.id })
		.from(player)
		.leftJoin(user, eq(user.playerId, player.id))
		.where(and(eq(player.id, playerId), isVisiblePlayer))
		.get()
	if (!picked) throw new Refusal(404, "This player doesn't exist.")
	if (picked.accountId !== null) throw new Refusal(409, PLAYER_HAS_ACCOUNT)
	return { id: picked.id, name: picked.name, insert: null }
}

const newPlayer = async ({ db, name }: NewPlayerParams) => {
	const cleaned = await checkPlayerName({ db, name })
	const id = crypto.randomUUID()
	return {
		id,
		name: cleaned,
		insert: db
			.insert(player)
			.values({ id, name: cleaned, nameKey: nameKey(cleaned) }),
	}
}

export const choosePlayer = async ({
	db,
	playerId,
	newPlayerName,
}: ChoosePlayerParams) => {
	if (playerId !== undefined && newPlayerName === undefined) {
		return pickPlayer({ db, playerId })
	}
	if (newPlayerName !== undefined && playerId === undefined) {
		return newPlayer({ db, name: newPlayerName })
	}
	throw new Refusal(400, "Pick a player or enter a new name.")
}
