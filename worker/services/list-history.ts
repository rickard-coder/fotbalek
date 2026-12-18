import { desc } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change } from "../db/schema"
import type { Viewer } from "../domain/permissions"
import { isSnapshotEntity, type Snapshot } from "../history/snapshots"
import { accountsFor, undoVerdict } from "../history/undo-permission"
import { versionKey, versionsOf } from "../history/versions-of"
import { olderThan } from "./older-than"

export const listHistoryInput = z.object({
	before: z.coerce.number().int().positive().optional(),
	beforeId: z.string().min(1).optional(),
})

export type ListHistoryInput = z.infer<typeof listHistoryInput>
type ListHistoryParams = ListHistoryInput & { db: Db; viewer: Viewer | null }

const PAGE_SIZE = 50

export const listHistory = async (params: ListHistoryParams) => {
	const { db, viewer, before, beforeId } = params
	const rows = await db
		.select()
		.from(change)
		.where(
			olderThan([
				{ column: change.at, value: before },
				{ column: change.id, value: beforeId },
			]),
		)
		.orderBy(desc(change.at), desc(change.id))
		.limit(PAGE_SIZE)
	const versions = await versionsOf({
		db,
		refs: rows.filter((row) => isSnapshotEntity(row.entity)),
	})
	const accounts = viewer ? await accountsFor({ db, rows }) : new Set<string>()
	const now = Date.now()
	return rows.map((row) => {
		const undoable =
			row.revertedAt === null &&
			isSnapshotEntity(row.entity) &&
			row.after !== null &&
			versions.get(versionKey(row)) === (row.after as Snapshot).version
		return {
			id: row.id,
			at: row.at,
			actorName: row.actorName,
			summary: row.summary,
			action: row.action,
			undoable,
			canUndo:
				undoable &&
				viewer !== null &&
				undoVerdict({ viewer, row, accounts, now }).ok,
		}
	})
}
