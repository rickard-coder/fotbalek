import { Refusal } from "../refusal"
import { checkMergeSource, moveMatchPlayers } from "../services/merge-players"
import { moveEntrants } from "../services/move-entrants"
import {
	CANNOT_UNDO,
	currentSnapshot,
	type UndoHandlerParams,
} from "./current-snapshot"
import { restoreSnapshot, type Snapshot } from "./snapshots"

const merged = (snapshot: Snapshot | null) => {
	if (snapshot?.entity !== "player") throw new Refusal(400, CANNOT_UNDO)
	return {
		...snapshot,
		rows: {
			...snapshot.rows,
			matchPlayer: snapshot.rows.matchPlayer ?? [],
			entrant: snapshot.rows.entrant ?? [],
		},
	}
}

export const undoMerge = async ({ db, undone }: UndoHandlerParams) => {
	const current = merged(await currentSnapshot({ db, undone }))
	const before = merged(undone.before)
	const after = merged(undone.after)
	if (undone.action === "split") {
		await checkMergeSource({ db, id: undone.entityId })
	}
	const restored = { ...before, version: current.version + 1 }
	const [seatedNow] = after.rows.matchPlayer
	const [seatedBefore] = before.rows.matchPlayer
	return {
		action: undone.action === "merge" ? "split" : "merge",
		before: {
			...current,
			rows: {
				...current.rows,
				matchPlayer: after.rows.matchPlayer,
				entrant: after.rows.entrant,
			},
		},
		after: restored,
		writes: [
			...restoreSnapshot({ db, snapshot: restored, from: current.version }),
			...(seatedNow && seatedBefore
				? moveMatchPlayers({
						db,
						matchIds: before.rows.matchPlayer.map((seat) => seat.matchId),
						from: seatedNow.playerId,
						to: seatedBefore.playerId,
					})
				: []),
			...moveEntrants({ db, rows: before.rows.entrant }),
		],
	}
}
