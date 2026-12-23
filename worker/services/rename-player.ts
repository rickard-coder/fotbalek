import { z } from "zod"
import type { Db } from "../db/get-db"
import { nameKey } from "../domain/name-key"
import { changeInsert } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { type PlayerSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { checkPlayerName } from "./check-player-name"
import { getPlayer } from "./get-player"
import { nameInput } from "./input-bounds"
import { type Acting, permitPlayers } from "./permit"

export const renamePlayerInput = z.object({
	name: nameInput,
	version: z.number().int(),
})

export type RenamePlayerInput = z.infer<typeof renamePlayerInput>
type RenamePlayerParams = RenamePlayerInput & {
	db: Db
	actor: Acting
	id: string
}

export const renamePlayer = async (params: RenamePlayerParams) => {
	const { db, actor, id, version } = params
	await permitPlayers({ db, actor, playerIds: [id] })
	const before = await getPlayer({ db, id })
	if (before.version !== version) throw new Refusal(409, STALE_VERSION)
	const name = await checkPlayerName({ db, name: params.name, exceptId: id })
	const [row] = before.rows.player
	if (name === row.name) return { id, name, version }
	const after = {
		entity: "player",
		version: version + 1,
		rows: { player: [{ ...row, name, nameKey: nameKey(name) }] },
	} satisfies PlayerSnapshot
	await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "player",
				entityId: id,
				action: "update",
				summary: `Renamed player ${row.name} to ${name}`,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: version }),
		])
		.catch((error) => {
			throw refuseConflict({ error, name })
		})
	return { id, name, version: after.version }
}
