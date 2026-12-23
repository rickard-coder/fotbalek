import { and, isNull, ne } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { cleanName, lookAlikeKey, nameKey } from "../domain/name-key"
import { Refusal } from "../refusal"

type CheckPlayerNameParams = { db: Db; name: string; exceptId?: string }

const NAME_LIMIT = 40

export const nameTaken = (name: string) => `The name ${name} is taken.`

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
	if (cleaned === "") throw new Refusal(400, "Enter a name.")
	if ([...cleaned].length > NAME_LIMIT) {
		throw new Refusal(400, `A name can have at most ${NAME_LIMIT} characters.`)
	}
	const key = nameKey(cleaned)
	const looks = lookAlikeKey(cleaned)
	// Every other player not deleted, so a name that only reads the same
	// (fullwidth letters, a hidden character in an older name) is caught too,
	// also for a hidden player, who would show next to it once brought back. A
	// hidden player's very same name stays free: bringing them back while it is
	// taken is refused anyway.
	const others = await db
		.select({
			name: player.name,
			nameKey: player.nameKey,
			hiddenAt: player.hiddenAt,
		})
		.from(player)
		.where(
			and(
				isNull(player.deletedAt),
				exceptId === undefined ? undefined : ne(player.id, exceptId),
			),
		)
	const taken = others.find((other) =>
		other.nameKey === key
			? other.hiddenAt === null
			: lookAlikeKey(other.name) === looks,
	)
	if (taken) throw new Refusal(409, nameTaken(taken.name))
	return cleaned
}
