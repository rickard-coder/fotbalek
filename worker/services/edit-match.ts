import { z } from "zod"
import type { Db } from "../db/get-db"
import { describeMatch } from "../history/describe-match"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { type MatchSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { checkMatch, checkTournament } from "./check-match"
import { getFinishedMatch } from "./get-finished-match"
import { durationMsOf, recordMatchInput } from "./record-match"
import { lineupOf, seatsOf } from "./seats-of"

export const editMatchInput = recordMatchInput.partial().extend({
	durationMinutes: z.number().int().positive().nullable().optional(),
	version: z.number().int(),
})

export type EditMatchInput = z.infer<typeof editMatchInput>
type EditMatchParams = EditMatchInput & { db: Db; actor: Actor; id: string }

export const editMatch = async (params: EditMatchParams) => {
	const { db, actor, id, version } = params
	const before = await getFinishedMatch({ db, id })
	if (before.version !== version) throw new Refusal(409, STALE_VERSION)
	const [row] = before.rows.match
	const seated = lineupOf(before.rows.matchPlayer)
	const blue = params.blue ?? seated.blue
	const orange = params.orange ?? seated.orange
	const edited = {
		...row,
		mode: params.mode ?? row.mode,
		scoreBlue: params.scoreBlue ?? row.scoreBlue,
		scoreOrange: params.scoreOrange ?? row.scoreOrange,
		playedAt: params.playedAt ?? row.playedAt,
		durationMs:
			params.durationMinutes === undefined
				? row.durationMs
				: durationMsOf(params.durationMinutes),
		tournamentId: params.tournamentId ?? row.tournamentId,
		blueEntrantId: params.blueEntrantId ?? row.blueEntrantId,
		orangeEntrantId: params.orangeEntrantId ?? row.orangeEntrantId,
		updatedAt: Date.now(),
	}
	await checkMatch({ db, ...edited, blue, orange })
	if (
		params.tournamentId !== undefined ||
		params.blueEntrantId !== undefined ||
		params.orangeEntrantId !== undefined
	) {
		await checkTournament({
			db,
			tournamentId: edited.tournamentId,
			entrantIds: [edited.blueEntrantId, edited.orangeEntrantId],
		})
	}
	const after = {
		entity: "match",
		version: version + 1,
		rows: {
			match: [edited],
			matchPlayer: seatsOf({ matchId: id, blue, orange }),
			matchSegment: before.rows.matchSegment,
		},
	} satisfies MatchSnapshot
	const description = await describeMatch({ db, ...edited, blue, orange })
	await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "match",
				entityId: id,
				action: "update",
				summary: `Upraven zápas ${description}`,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: version }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { id, version: after.version }
}
