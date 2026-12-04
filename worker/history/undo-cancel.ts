import { Refusal } from "../refusal"
import { stoppedSnapshot } from "../services/cancel-match"
import {
	CANNOT_UNDO,
	checkSeatedPlayers,
	currentSnapshot,
	type UndoHandlerParams,
} from "./current-snapshot"
import { restoreSnapshot } from "./snapshots"

export const undoCancel = async ({ db, undone }: UndoHandlerParams) => {
	const current = await currentSnapshot({ db, undone })
	if (current.entity !== "match") throw new Refusal(400, CANNOT_UNDO)
	const after = stoppedSnapshot({
		snapshot: current,
		now: Date.now(),
		deletedAt: null,
	})
	await checkSeatedPlayers({ db, snapshot: after })
	return {
		action: "undo",
		before: current,
		after,
		writes: restoreSnapshot({ db, snapshot: after, from: current.version }),
	}
}
