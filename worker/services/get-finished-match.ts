import type { Db } from "../db/get-db"
import { snapshotOf } from "../history/snapshots"
import { Refusal } from "../refusal"

type GetFinishedMatchParams = { db: Db; id: string }

export const MATCH_MISSING = "Zápas neexistuje."

export const getFinishedMatch = async ({ db, id }: GetFinishedMatchParams) => {
	const snapshot = await snapshotOf({ db, entity: "match", id })
	const [row] = snapshot?.rows.match ?? []
	if (
		!snapshot ||
		!row ||
		row.status !== "finished" ||
		row.deletedAt !== null
	) {
		throw new Refusal(404, MATCH_MISSING)
	}
	return snapshot
}
