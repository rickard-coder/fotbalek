import type { Db } from "../db/get-db"
import { markMatchDeleted } from "../services/delete-match"
import { planPlayerRemoval } from "../services/delete-player"
import { nextTournament } from "../services/save-tournament"
import { currentSnapshot, type UndoHandlerParams } from "./current-snapshot"
import { restoreSnapshot, type Snapshot } from "./snapshots"

type RemovedParams = { db: Db; snapshot: Snapshot }

const removed = async ({ db, snapshot }: RemovedParams) => {
	switch (snapshot.entity) {
		case "match":
			return markMatchDeleted({ snapshot, now: Date.now() })
		case "player":
			return (await planPlayerRemoval({ db, snapshot })).after
		case "tournament":
			return nextTournament({ snapshot, changes: { deletedAt: Date.now() } })
	}
}

export const undoCreate = async ({ db, undone }: UndoHandlerParams) => {
	const current = await currentSnapshot({ db, undone })
	const after = await removed({ db, snapshot: current })
	return {
		action: "undo",
		before: current,
		after,
		writes: restoreSnapshot({ db, snapshot: after, from: current.version }),
	}
}
