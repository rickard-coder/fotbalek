import { and, eq, isNull } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { player, user } from "../db/schema"
import type { Env } from "../env"
import { findInvite } from "./find-invite"

export const previewInviteInput = z.object({
	token: z.string().min(1).max(200),
})

type PreviewInviteParams = z.infer<typeof previewInviteInput> & {
	db: Db
	env: Env
}

const playersWithoutAccount = async (db: Db) => {
	const players = await db
		.select({ id: player.id, name: player.name })
		.from(player)
		.leftJoin(user, eq(user.playerId, player.id))
		.where(
			and(isNull(user.id), isNull(player.hiddenAt), isNull(player.deletedAt)),
		)
	return players.toSorted((a, b) => a.name.localeCompare(b.name, "cs"))
}

export const previewInvite = async (params: PreviewInviteParams) => {
	const { kind } = await findInvite(params)
	if (kind === "recovery") return { kind }
	return { kind, players: await playersWithoutAccount(params.db) }
}
