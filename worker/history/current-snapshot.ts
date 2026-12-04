import { and, inArray, isNotNull } from "drizzle-orm"
import type { BatchItem } from "drizzle-orm/batch"
import type { Db } from "../db/get-db"
import { type change, player } from "../db/schema"
import { Refusal } from "../refusal"
import { STALE_VERSION } from "./refuse-conflict"
import { type Snapshot, snapshotOf } from "./snapshots"

export type UndoableChange = Omit<
	typeof change.$inferSelect,
	"entity" | "before" | "after"
> & { entity: Snapshot["entity"]; before: Snapshot | null; after: Snapshot }

export type UndoHandlerParams = { db: Db; undone: UndoableChange }

export type UndoPlan = {
	action: string
	before: Snapshot
	after: Snapshot
	writes: BatchItem<"sqlite">[]
}

export type UndoHandler = (params: UndoHandlerParams) => Promise<UndoPlan>

type CheckSeatedPlayersParams = { db: Db; snapshot: Snapshot }

export const CANNOT_UNDO = "Tuhle změnu nejde vrátit."

export const currentSnapshot = async ({ db, undone }: UndoHandlerParams) => {
	const current = await snapshotOf({
		db,
		entity: undone.entity,
		id: undone.entityId,
	})
	if (!current) throw new Refusal(410, "Tohle už nejde obnovit.")
	if (current.version !== undone.after.version) {
		throw new Refusal(409, STALE_VERSION)
	}
	return current
}

export const checkSeatedPlayers = async ({
	db,
	snapshot,
}: CheckSeatedPlayersParams) => {
	if (
		snapshot.entity !== "match" ||
		snapshot.rows.match[0].deletedAt !== null
	) {
		return
	}
	const deleted = await db
		.select({ id: player.id })
		.from(player)
		.where(
			and(
				inArray(
					player.id,
					snapshot.rows.matchPlayer.map((seat) => seat.playerId),
				),
				isNotNull(player.deletedAt),
			),
		)
		.limit(1)
	if (deleted.length > 0) {
		throw new Refusal(409, "Hráč z tohohle zápasu byl mezitím smazán.")
	}
}
