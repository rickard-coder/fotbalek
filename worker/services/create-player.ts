import { z } from "zod"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { nameKey } from "../domain/name-key"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import type { PlayerSnapshot } from "../history/snapshots"
import { checkPlayerName } from "./check-player-name"
import { nameInput } from "./input-bounds"

export const createPlayerInput = z.object({ name: nameInput })

export type CreatePlayerInput = z.infer<typeof createPlayerInput>
type CreatePlayerParams = CreatePlayerInput & { db: Db; actor: Actor }

export const createPlayer = async (params: CreatePlayerParams) => {
	const { db, actor } = params
	const name = await checkPlayerName({ db, name: params.name })
	const row = {
		id: crypto.randomUUID(),
		name,
		nameKey: nameKey(name),
		createdAt: Date.now(),
		hiddenAt: null,
		deletedAt: null,
	}
	const after = {
		entity: "player",
		version: 1,
		rows: { player: [row] },
	} satisfies PlayerSnapshot
	await db
		.batch([
			db.insert(player).values({ ...row, version: after.version }),
			changeInsert({
				db,
				actor,
				entity: "player",
				entityId: row.id,
				action: "create",
				summary: `Added player ${name}`,
				before: null,
				after,
			}),
		])
		.catch((error) => {
			throw refuseConflict({ error, name })
		})
	return { id: row.id, name, version: after.version }
}
