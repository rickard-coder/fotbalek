import { desc, lt } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change } from "../db/schema"
import { isSnapshotEntity, type Snapshot } from "../history/snapshots"
import { versionKey, versionsOf } from "../history/versions-of"

export const listHistoryInput = z.object({
	before: z.coerce.number().int().positive().optional(),
})

export type ListHistoryInput = z.infer<typeof listHistoryInput>
type ListHistoryParams = ListHistoryInput & { db: Db }

const PAGE_SIZE = 50

export const listHistory = async (params: ListHistoryParams) => {
	const { db, before } = params
	const rows = await db
		.select()
		.from(change)
		.where(before === undefined ? undefined : lt(change.at, before))
		.orderBy(desc(change.at), desc(change.id))
		.limit(PAGE_SIZE)
	const versions = await versionsOf({
		db,
		refs: rows.filter((row) => isSnapshotEntity(row.entity)),
	})
	return rows.map((row) => ({
		id: row.id,
		at: row.at,
		actorName: row.actorName,
		summary: row.summary,
		action: row.action,
		undoable:
			row.revertedAt === null &&
			isSnapshotEntity(row.entity) &&
			row.after !== null &&
			versions.get(versionKey(row)) === (row.after as Snapshot).version,
	}))
}
