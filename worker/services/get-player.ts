import type { Db } from "../db/get-db"
import { snapshotOf } from "../history/snapshots"
import { Refusal } from "../refusal"

type GetPlayerParams = { db: Db; id: string }

export const getPlayer = async ({ db, id }: GetPlayerParams) => {
	const snapshot = await snapshotOf({ db, entity: "player", id })
	const [row] = snapshot?.rows.player ?? []
	if (!snapshot || !row || row.hiddenAt !== null || row.deletedAt !== null) {
		throw new Refusal(404, "This player doesn't exist.")
	}
	return snapshot
}
