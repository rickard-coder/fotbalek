import type { Db } from "../db/get-db"
import { canChangeMatch } from "../domain/permissions"
import { describeMatch } from "../history/describe-match"
import { changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import { type MatchSnapshot, restoreSnapshot } from "../history/snapshots"
import { getFinishedMatch } from "./get-finished-match"
import { type Acting, matchFactsOf, permit } from "./permit"
import { planTournamentEdit } from "./plan-tournament-edit"
import { lineupOf } from "./seats-of"

type DeleteMatchParams = { db: Db; actor: Acting; id: string }
type MarkMatchDeletedParams = { snapshot: MatchSnapshot; now: number }

export const markMatchDeleted = ({ snapshot, now }: MarkMatchDeletedParams) =>
	({
		...snapshot,
		version: snapshot.version + 1,
		rows: {
			...snapshot.rows,
			match: [{ ...snapshot.rows.match[0], deletedAt: now, updatedAt: now }],
		},
	}) satisfies MatchSnapshot

export const deleteMatch = async ({ db, actor, id }: DeleteMatchParams) => {
	const before = await getFinishedMatch({ db, id })
	permit(
		canChangeMatch({
			viewer: actor,
			match: matchFactsOf(before),
			now: Date.now(),
		}),
	)
	const after = markMatchDeleted({ snapshot: before, now: Date.now() })
	const [row] = before.rows.match
	const tournamentPlan = await planTournamentEdit({
		db,
		before: row,
		after: null,
	})
	const description = await describeMatch({
		db,
		...row,
		...lineupOf(before.rows.matchPlayer),
	})
	const [[logged]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "delete",
				summary: `Deleted match ${description}${tournamentPlan.note}`,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: before.version }),
			...tournamentPlan.writes,
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { changeId: logged!.id }
}
