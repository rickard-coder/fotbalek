import { type SQLWrapper, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, matchPlayer } from "../db/schema"
import { Refusal } from "../refusal"
import { checkMergeSource, moveMatchPlayers } from "../services/merge-players"
import { moveEntrants } from "../services/move-entrants"
import {
	CANNOT_UNDO,
	currentSnapshot,
	type UndoHandlerParams,
} from "./current-snapshot"
import { STALE_VERSION } from "./refuse-conflict"
import {
	type MatchPlayerRow,
	restoreSnapshot,
	type Snapshot,
} from "./snapshots"
import type { EntrantRow } from "./tournament-snapshot"

type CheckMovedRowsParams = {
	db: Db
	seats: MatchPlayerRow[]
	entrants: EntrantRow[]
}

const listed = (column: SQLWrapper, ids: string[]) =>
	sql`${column} in (select value from json_each(${JSON.stringify(ids)}))`

const seatKey = ({ matchId, side, position, playerId }: MatchPlayerRow) =>
	[matchId, side, position, playerId].join()

const entrantKey = ({ id, playerAId, playerBId }: EntrantRow) =>
	[id, playerAId, playerBId].join()

const checkMovedRows = async ({
	db,
	seats,
	entrants,
}: CheckMovedRowsParams) => {
	const [seated, entered] = await db.batch([
		db
			.select()
			.from(matchPlayer)
			.where(
				listed(
					matchPlayer.matchId,
					seats.map((seat) => seat.matchId),
				),
			),
		db
			.select()
			.from(entrant)
			.where(
				listed(
					entrant.id,
					entrants.map((row) => row.id),
				),
			),
	])
	const seatedNow = new Set(seated.map(seatKey))
	const enteredNow = new Set(entered.map(entrantKey))
	const remaining = new Set(seated.map((seat) => seat.matchId))
	const existing = new Set(entered.map((row) => row.id))
	const moved =
		seats.every(
			(seat) => !remaining.has(seat.matchId) || seatedNow.has(seatKey(seat)),
		) &&
		entrants.every(
			(row) => !existing.has(row.id) || enteredNow.has(entrantKey(row)),
		)
	if (!moved) throw new Refusal(409, STALE_VERSION)
}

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
	await checkMovedRows({
		db,
		seats: after.rows.matchPlayer,
		entrants: after.rows.entrant,
	})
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
