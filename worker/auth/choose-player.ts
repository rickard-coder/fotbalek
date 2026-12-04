import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player, user } from "../db/schema"
import { cleanName, nameKey } from "../domain/name-key"
import { Refusal } from "../refusal"

type ChoosePlayerParams = {
	db: Db
	playerId?: string
	newPlayerName?: string
}
type PickPlayerParams = { db: Db; playerId: string }
type NewPlayerParams = { db: Db; name: string }

export const PLAYER_HAS_ACCOUNT = "Tento hráč už má účet."

export const nameTaken = (name: string) => `Hráč „${name}“ už existuje.`

const isVisible = and(isNull(player.hiddenAt), isNull(player.deletedAt))

const pickPlayer = async ({ db, playerId }: PickPlayerParams) => {
	const picked = await db
		.select({ id: player.id, name: player.name, accountId: user.id })
		.from(player)
		.leftJoin(user, eq(user.playerId, player.id))
		.where(and(eq(player.id, playerId), isVisible))
		.get()
	if (!picked) throw new Refusal(404, "Hráč neexistuje.")
	if (picked.accountId !== null) throw new Refusal(409, PLAYER_HAS_ACCOUNT)
	return { id: picked.id, name: picked.name, insert: null }
}

const newPlayer = async ({ db, name }: NewPlayerParams) => {
	const cleaned = cleanName(name)
	if (cleaned === "") throw new Refusal(400, "Zadej jméno hráče.")
	const key = nameKey(cleaned)
	const taken = await db
		.select({ name: player.name })
		.from(player)
		.where(and(eq(player.nameKey, key), isVisible))
		.get()
	if (taken) throw new Refusal(409, nameTaken(taken.name))
	const id = crypto.randomUUID()
	return {
		id,
		name: cleaned,
		insert: db.insert(player).values({ id, name: cleaned, nameKey: key }),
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
	throw new Refusal(400, "Vyber hráče, nebo zadej nové jméno.")
}
