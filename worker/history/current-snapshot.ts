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

export const CANNOT_UNDO = "This change can't be undone."

export const currentSnapshot = async ({ db, undone }: UndoHandlerParams) => {
	const current = await snapshotOf({
		db,
		entity: undone.entity,
		id: undone.entityId,
	})
	if (!current) throw new Refusal(410, "This can't be restored anymore.")
	if (current.version !== undone.after.version) {
		throw new Refusal(409, STALE_VERSION)
	}
	return current
}

const seatedPlayerIds = (snapshot: Snapshot) => {
	switch (snapshot.entity) {
		case "match":
			return snapshot.rows.match[0].deletedAt === null
				? snapshot.rows.matchPlayer.map((seat) => seat.playerId)
				: []
		case "tournament":
			return snapshot.rows.tournament[0].deletedAt === null
				? snapshot.rows.entrant.flatMap(({ playerAId, playerBId }) =>
						playerBId === null ? [playerAId] : [playerAId, playerBId],
					)
				: []
		case "player":
			return []
	}
}

export const checkSeatedPlayers = async ({
	db,
	snapshot,
}: CheckSeatedPlayersParams) => {
	const seated = seatedPlayerIds(snapshot)
	if (seated.length === 0) return
	const deleted = await db
		.select({ id: player.id })
		.from(player)
		.where(and(inArray(player.id, seated), isNotNull(player.deletedAt)))
		.limit(1)
	if (deleted.length > 0) {
		throw new Refusal(409, "A player from this match has been deleted.")
	}
}
