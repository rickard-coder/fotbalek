import { and, isNull, ne } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { cleanName, lookAlikeKey, nameKey } from "../domain/name-key"
import { Refusal } from "../refusal"

type CheckPlayerNameParams = { db: Db; name: string; exceptId?: string }

const NAME_LIMIT = 40

export const nameTaken = (name: string) => `Hráč „${name}“ už existuje.`

export const isVisiblePlayer = and(
	isNull(player.hiddenAt),
	isNull(player.deletedAt),
)

export const checkPlayerName = async ({
	db,
	name,
	exceptId,
}: CheckPlayerNameParams) => {
	const cleaned = cleanName(name)
	if (cleaned === "") throw new Refusal(400, "Zadej jméno hráče.")
	if ([...cleaned].length > NAME_LIMIT) {
		throw new Refusal(400, `Jméno může mít nejvýš ${NAME_LIMIT} znaků.`)
	}
	const key = nameKey(cleaned)
	const looks = lookAlikeKey(cleaned)
	// Every other visible player, so a name that only reads the same (fullwidth
	// letters, a hidden character in an older name) is caught too.
	const others = await db
		.select({ name: player.name, nameKey: player.nameKey })
		.from(player)
		.where(
			and(
				isVisiblePlayer,
				exceptId === undefined ? undefined : ne(player.id, exceptId),
			),
		)
	const taken = others.find(
		(other) => other.nameKey === key || lookAlikeKey(other.name) === looks,
	)
	if (taken) throw new Refusal(409, nameTaken(taken.name))
	return cleaned
}
