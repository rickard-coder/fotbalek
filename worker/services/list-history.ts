import { type AnyColumn, and, desc, ne, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change } from "../db/schema"
import type { Viewer } from "../domain/permissions"
import { isSnapshotEntity } from "../history/snapshots"
import {
	accountsFor,
	type SnapshotFacts,
	undoVerdict,
} from "../history/undo-permission"
import { versionKey, versionsOf } from "../history/versions-of"
import { idInput } from "./input-bounds"
import { olderThan } from "./older-than"

export const listHistoryInput = z.object({
	before: z.coerce.number().int().positive().optional(),
	beforeId: idInput.optional(),
})

export type ListHistoryInput = z.infer<typeof listHistoryInput>
type ListHistoryParams = ListHistoryInput & { db: Db; viewer: Viewer | null }

const PAGE_SIZE = 50

// The facts the undo rule needs from one side of a change, picked out inside
// the database, so a page of history never loads whole snapshots.
const factsOf = (snapshot: AnyColumn) => {
	const at = (path: string) => sql`json_extract(${snapshot}, ${path})`
	const seatIds = sql`json((select json_group_array(distinct json_extract(value, '$.playerId')) from json_each(${snapshot}, '$.rows.matchPlayer')))`
	return sql<string | null>`case ${at("$.entity")}
		when 'match' then json_object('entity', 'match', 'createdBy', ${at("$.rows.match[0].createdBy")}, 'playedAt', ${at("$.rows.match[0].playedAt")}, 'createdAt', ${at("$.rows.match[0].createdAt")}, 'playerIds', ${seatIds})
		when 'tournament' then json_object('entity', 'tournament', 'createdBy', ${at("$.rows.tournament[0].createdBy")})
		when 'player' then json_object('entity', 'player', 'playerIds', ${seatIds})
	end`
}

const parseFacts = (facts: string | null) =>
	facts === null ? null : (JSON.parse(facts) as SnapshotFacts)

export const listHistory = async (params: ListHistoryParams) => {
	const { db, viewer, before, beforeId } = params
	const rows = (
		await db
			.select({
				id: change.id,
				at: change.at,
				actorName: change.actorName,
				summary: change.summary,
				action: change.action,
				entity: change.entity,
				entityId: change.entityId,
				revertedAt: change.revertedAt,
				version: sql<number | null>`json_extract(${change.after}, '$.version')`,
				before: factsOf(change.before),
				after: factsOf(change.after),
			})
			.from(change)
			.where(
				and(
					// Invites, recoveries and removed access are for members only.
					viewer === null ? ne(change.entity, "account") : undefined,
					olderThan([
						{ column: change.at, value: before },
						{ column: change.id, value: beforeId },
					]),
				),
			)
			.orderBy(desc(change.at), desc(change.id))
			.limit(PAGE_SIZE)
	).map((row) => ({
		...row,
		before: parseFacts(row.before),
		after: parseFacts(row.after),
	}))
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
			row.version !== null &&
			versions.get(versionKey(row)) === row.version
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
