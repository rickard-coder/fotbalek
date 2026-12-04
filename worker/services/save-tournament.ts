import type { Db } from "../db/get-db"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import {
	type EntrantRow,
	restoreTournament,
	type TournamentRow,
	type TournamentSnapshot,
} from "../history/tournament-snapshot"

type NextTournamentParams = {
	snapshot: TournamentSnapshot
	changes?: Partial<TournamentRow>
	entrants?: EntrantRow[]
}

type SaveTournamentParams = NextTournamentParams & {
	db: Db
	actor: Actor
	action: string
	summary: string
}

export const nextTournament = ({
	snapshot,
	changes = {},
	entrants = snapshot.rows.entrant,
}: NextTournamentParams) =>
	({
		...snapshot,
		version: snapshot.version + 1,
		rows: {
			tournament: [{ ...snapshot.rows.tournament[0], ...changes }],
			entrant: entrants,
		},
	}) satisfies TournamentSnapshot

export const saveTournament = async ({
	db,
	actor,
	action,
	summary,
	...next
}: SaveTournamentParams) => {
	const before = next.snapshot
	const after = nextTournament(next)
	const [[logged]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "tournament",
				entityId: before.rows.tournament[0].id,
				action,
				summary,
				before,
				after,
			}),
			...restoreTournament({ db, snapshot: after, from: before.version }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { changeId: logged!.id, version: after.version }
}
