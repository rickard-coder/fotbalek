import type { Db } from "../db/get-db"
import { canCancelLive } from "../domain/permissions"
import { describeMatch } from "../history/describe-match"
import { changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import {
	type MatchSnapshot,
	restoreSnapshot,
	snapshotOf,
} from "../history/snapshots"
import { checkLiveStatus } from "./check-live-status"
import { type Acting, matchFactsOf, permit } from "./permit"
import { lineupOf } from "./seats-of"

type CancelMatchParams = { db: Db; actor: Acting; id: string }
type StoppedSnapshotParams = {
	snapshot: MatchSnapshot
	now: number
	deletedAt: number | null
}

export const stoppedSnapshot = ({
	snapshot,
	now,
	deletedAt,
}: StoppedSnapshotParams) =>
	({
		...snapshot,
		version: snapshot.version + 1,
		rows: {
			...snapshot.rows,
			match: [
				{
					...snapshot.rows.match[0],
					status: "paused",
					updatedAt: now,
					deletedAt,
				},
			],
			matchSegment: snapshot.rows.matchSegment.map((segment) => ({
				...segment,
				endedAt: segment.endedAt ?? now,
			})),
		},
	}) satisfies MatchSnapshot

export const cancelMatch = async ({ db, actor, id }: CancelMatchParams) => {
	const before = await snapshotOf({ db, entity: "match", id })
	const row = checkLiveStatus({
		row: before?.rows.match[0],
		allowed: ["live", "paused"],
	})
	permit(canCancelLive({ viewer: actor, match: matchFactsOf(before!) }))
	const now = Date.now()
	const after = stoppedSnapshot({ snapshot: before!, now, deletedAt: now })
	const description = await describeMatch({
		db,
		...row,
		...lineupOf(before!.rows.matchPlayer),
	})
	const [[logged]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "cancel",
				summary: `Zrušen rozehraný zápas ${description}`,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: before!.version }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { changeId: logged!.id }
}
