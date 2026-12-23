import { and, desc, eq, gte, isNull, ne, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change, match } from "../db/schema"
import { reopenOpen } from "../domain/reopen-window"
import { normaliseRoleSwaps } from "../domain/role-swaps"
import { describeMatch } from "../history/describe-match"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import {
	type MatchSnapshot,
	restoreSnapshot,
	snapshotOf,
} from "../history/snapshots"
import { Refusal } from "../refusal"
import { checkLiveStatus } from "./check-live-status"
import { clampRoleSwaps } from "./clamp-role-swaps"
import { MATCH_MISSING } from "./get-finished-match"
import { getLiveMatch } from "./list-live-matches"
import { pauseLive } from "./pause-match"
import { lineupOf } from "./seats-of"
import { checkSeen, isSeenSql, seenScoreInput } from "./seen-score"

// The finished screen asks to reopen; a match in play only ever loses its last
// goal. Keeping the two apart stops a second phone still showing the finish
// from taking a goal off the match the first phone just reopened.
export const undoGoalInput = z.object({
	reopen: z.boolean().optional(),
	seen: seenScoreInput,
})

type UndoGoalInput = z.infer<typeof undoGoalInput>
type ReopenMatchParams = { db: Db; actor: Actor; id: string }
type UndoGoalParams = ReopenMatchParams & UndoGoalInput
type ReopenedParams = { snapshot: MatchSnapshot; now: number }
type FollowedUpParams = { db: Db; row: MatchSnapshot["rows"]["match"][0] }

export const REOPEN_REFUSED = "The winning goal can't be undone anymore."
export const FOLLOWED_UP =
	"Another match in the tournament already follows this one."

// The match as it was just before its winning goal: live again, in a new segment.
const reopened = ({ snapshot, now }: ReopenedParams) => {
	const [row] = snapshot.rows.match
	const winner = row.goalLog.at(-1)
	const scoreBlue = row.scoreBlue - Number(winner === "blue")
	const scoreOrange = row.scoreOrange - Number(winner === "orange")
	return {
		...snapshot,
		version: snapshot.version + 1,
		rows: {
			...snapshot.rows,
			match: [
				{
					...row,
					status: "live",
					scoreBlue,
					scoreOrange,
					goalLog: row.goalLog.slice(0, -1),
					roleSwaps: normaliseRoleSwaps({
						swaps: row.roleSwaps,
						scoreBlue,
						scoreOrange,
					}),
					playedAt: snapshot.rows.matchSegment[0]?.startedAt ?? row.playedAt,
					durationMs: null,
					lastScoreAt: now,
					updatedAt: now,
				},
			],
			matchSegment: [
				...snapshot.rows.matchSegment,
				{
					id: crypto.randomUUID(),
					matchId: row.id,
					startedAt: now,
					endedAt: null,
				},
			],
		},
	} satisfies MatchSnapshot
}

// A tournament match entered after this one finished may depend on its result.
const followedUp = async ({ db, row }: FollowedUpParams) =>
	row.tournamentId !== null &&
	(await db
		.select({ id: match.id })
		.from(match)
		.where(
			and(
				eq(match.tournamentId, row.tournamentId),
				ne(match.id, row.id),
				isNull(match.deletedAt),
				gte(match.createdAt, row.playedAt),
			),
		)
		.limit(1)
		.get()) !== undefined

// Taking back the winning goal reopens a match finished by live scoring, while
// nothing has changed since and the finish is recent; its recording is reverted.
const reopenMatch = async ({ db, actor, id }: ReopenMatchParams) => {
	const before = await snapshotOf({ db, entity: "match", id })
	const [row] = before?.rows.match ?? []
	if (!before || !row || row.deletedAt !== null) {
		throw new Refusal(404, MATCH_MISSING)
	}
	const recorded = await db
		.select({ id: change.id, at: change.at, after: change.after })
		.from(change)
		.where(
			and(
				eq(change.entity, "match"),
				eq(change.entityId, id),
				eq(change.action, "create"),
				isNull(change.revertedAt),
			),
		)
		.orderBy(desc(change.at))
		.limit(1)
		.get()
	const now = Date.now()
	if (
		row.status !== "finished" ||
		row.goalLog.length === 0 ||
		!recorded ||
		(recorded.after as MatchSnapshot | null)?.version !== before.version ||
		!reopenOpen({ finishedAt: recorded.at, now })
	) {
		throw new Refusal(409, REOPEN_REFUSED)
	}
	if (await followedUp({ db, row })) throw new Refusal(409, FOLLOWED_UP)
	const after = reopened({ snapshot: before, now })
	const description = await describeMatch({
		db,
		...row,
		...lineupOf(before.rows.matchPlayer),
	})
	await db
		.batch([
			...pauseLive({ db, now, matches: ne(match.id, id) }),
			...restoreSnapshot({ db, snapshot: after, from: before.version }),
			db
				.update(change)
				.set({ revertedAt: now, revertedBy: actor.id })
				.where(and(eq(change.id, recorded.id), isNull(change.revertedAt))),
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "reopen",
				summary: `Undone winning goal: ${description}`,
				before,
				after,
			}),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return getLiveMatch({ db, id, viewerId: actor.id })
}

export const undoGoal = async (params: UndoGoalParams) => {
	const { db, actor, id, reopen, seen } = params
	if (reopen) return reopenMatch({ db, actor, id })
	const now = Date.now()
	const last = sql`json_extract(${match.goalLog}, '$[#-1]')`
	const scoreBlue = sql`${match.scoreBlue} - (${last} = 'blue')`
	const scoreOrange = sql`${match.scoreOrange} - (${last} = 'orange')`
	const [undone] = await db
		.update(match)
		.set({
			scoreBlue,
			scoreOrange,
			goalLog: sql`json_remove(${match.goalLog}, '$[#-1]')`,
			roleSwaps: clampRoleSwaps({ scoreBlue, scoreOrange }),
			lastScoreAt: now,
			updatedAt: now,
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				eq(match.status, "live"),
				isNull(match.deletedAt),
				sql`json_array_length(${match.goalLog}) > 0`,
				isSeenSql(seen),
			),
		)
		.returning({ id: match.id })
	if (undone) return getLiveMatch({ db, id, viewerId: actor.id })
	const row = await db.select().from(match).where(eq(match.id, id)).get()
	const live = checkLiveStatus({ row, allowed: ["live"] })
	checkSeen({ row: live, seen })
	throw new Refusal(
		409,
		live.goalLog.length === 0 ? "No goals yet." : STALE_VERSION,
	)
}
