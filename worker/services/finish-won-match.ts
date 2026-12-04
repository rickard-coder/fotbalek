import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchSegment } from "../db/schema"
import { GOAL } from "../domain/game-rules"
import { playingTimeMs } from "../domain/playing-time"
import { bumpVersion } from "../history/bump-version"
import { describeMatch } from "../history/describe-match"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { type MatchSnapshot, snapshotOf } from "../history/snapshots"
import { Refusal } from "../refusal"
import { lineupOf } from "./seats-of"

type ScoreRow = { scoreBlue: number; scoreOrange: number }
type FinishWonMatchParams = { db: Db; actor: Actor; id: string }
type FinishedSnapshotParams = { snapshot: MatchSnapshot; now: number }

const FINISH_ATTEMPTS = 3

export const hasWinner = ({ scoreBlue, scoreOrange }: ScoreRow) =>
	scoreBlue >= GOAL || scoreOrange >= GOAL

const finishedSnapshot = ({ snapshot, now }: FinishedSnapshotParams) => {
	const segments = snapshot.rows.matchSegment.map((segment) => ({
		...segment,
		endedAt: segment.endedAt ?? now,
	}))
	return {
		...snapshot,
		version: snapshot.version + 1,
		rows: {
			...snapshot.rows,
			match: [
				{
					...snapshot.rows.match[0],
					status: "finished",
					playedAt: now,
					durationMs: playingTimeMs({ segments, now }),
					updatedAt: now,
				},
			],
			matchSegment: segments,
		},
	} satisfies MatchSnapshot
}

const tryFinish = async ({ db, actor, id }: FinishWonMatchParams) => {
	const current = await snapshotOf({ db, entity: "match", id })
	const [row] = current?.rows.match ?? []
	if (
		!current ||
		!row ||
		row.deletedAt !== null ||
		row.status === "finished" ||
		!hasWinner(row)
	) {
		return { settled: true, row }
	}
	const now = Date.now()
	const after = finishedSnapshot({ snapshot: current, now })
	const [finished] = after.rows.match
	const description = await describeMatch({
		db,
		...row,
		...lineupOf(current.rows.matchPlayer),
	})
	const written = await db
		.batch([
			db
				.update(match)
				.set({
					status: finished.status,
					playedAt: finished.playedAt,
					durationMs: finished.durationMs,
					updatedAt: now,
					version: bumpVersion({
						column: match.version,
						from: current.version,
					}),
				})
				.where(eq(match.id, id)),
			db
				.update(matchSegment)
				.set({ endedAt: now })
				.where(and(eq(matchSegment.matchId, id), isNull(matchSegment.endedAt))),
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "create",
				summary: `Zapsán zápas ${description}`,
				before: null,
				after,
			}),
		])
		.then(
			() => true,
			(error) => {
				if (refuseConflict({ error }) instanceof Refusal) return false
				throw error
			},
		)
	return { settled: written, row: finished }
}

export const finishWonMatch = async (params: FinishWonMatchParams) => {
	for (let attempt = 0; attempt < FINISH_ATTEMPTS; attempt++) {
		const { settled, row } = await tryFinish(params)
		if (settled) return row
	}
	throw new Refusal(409, STALE_VERSION)
}
