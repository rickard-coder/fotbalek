import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { change } from "../db/schema"
import { Refusal } from "../refusal"
import { type Acting, permit } from "../services/permit"
import { planMatchRestore } from "../services/plan-match-restore"
import { planTournamentRestore } from "../services/plan-tournament-restore"
import {
	CANNOT_UNDO,
	checkSeatedPlayers,
	currentSnapshot,
	type UndoHandler,
	type UndoHandlerParams,
} from "./current-snapshot"
import { changeInsert } from "./record-change"
import { refuseConflict, STALE_VERSION } from "./refuse-conflict"
import { isSnapshotEntity, restoreSnapshot, type Snapshot } from "./snapshots"
import { undoCancel } from "./undo-cancel"
import { undoCreate } from "./undo-create"
import { undoMerge } from "./undo-merge"
import { accountsFor, changeFactsOf, undoVerdict } from "./undo-permission"
import { undoSummary } from "./undo-summary"

type UndoChangeParams = { db: Db; changeId: string; actor: Acting }

export type ChangeRow = typeof change.$inferSelect

const restoreBefore = async ({ db, undone }: UndoHandlerParams) => {
	if (!undone.before) throw new Refusal(400, CANNOT_UNDO)
	const current = await currentSnapshot({ db, undone })
	const restored = { ...undone.before, version: current.version + 1 }
	await checkSeatedPlayers({ db, snapshot: restored })
	return {
		action: "undo",
		before: current,
		after: restored,
		writes: restoreSnapshot({ db, snapshot: restored, from: current.version }),
	}
}

const UNDO_BY_ACTION: Partial<Record<string, UndoHandler>> = {
	create: undoCreate,
	cancel: undoCancel,
	merge: undoMerge,
	split: undoMerge,
}

const undoableOf = (row: ChangeRow) => {
	if (!isSnapshotEntity(row.entity) || row.after === null) {
		throw new Refusal(400, CANNOT_UNDO)
	}
	if (row.revertedAt !== null) throw new Refusal(409, STALE_VERSION)
	return {
		...row,
		entity: row.entity,
		before: row.before as Snapshot | null,
		after: row.after as Snapshot,
	}
}

export const undoChange = async ({ db, changeId, actor }: UndoChangeParams) => {
	const row = await db
		.select()
		.from(change)
		.where(eq(change.id, changeId))
		.get()
	if (!row) throw new Refusal(404, "This change doesn't exist.")
	const facts = changeFactsOf(row)
	permit(
		undoVerdict({
			viewer: actor,
			row: facts,
			accounts: await accountsFor({ db, rows: [facts] }),
			now: Date.now(),
		}),
	)
	const undone = undoableOf(row)
	const undo = UNDO_BY_ACTION[undone.action] ?? restoreBefore
	const planned = await undo({ db, undone })
	const { action, before } = planned
	const after =
		before.entity === "tournament" && planned.after.entity === "tournament"
			? await planTournamentRestore({
					db,
					current: before,
					restored: planned.after,
				})
			: planned.after
	const writes =
		after === planned.after
			? planned.writes
			: restoreSnapshot({ db, snapshot: after, from: before.version })
	const tournamentPlan =
		before.entity === "match" && after.entity === "match"
			? await planMatchRestore({ db, current: before, restored: after })
			: { writes: [], note: "" }
	const [[reverse]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: undone.entity,
				entityId: undone.entityId,
				action,
				summary: `${undoSummary(undone.summary)}${tournamentPlan.note}`,
				before,
				after,
			}),
			db
				.update(change)
				.set({ revertedAt: Date.now(), revertedBy: actor.id })
				.where(and(eq(change.id, undone.id), isNull(change.revertedAt))),
			...writes,
			...tournamentPlan.writes,
		])
		.catch((error) => {
			throw refuseConflict({
				error,
				name: after.entity === "player" ? after.rows.player[0].name : undefined,
			})
		})
	return reverse!
}
