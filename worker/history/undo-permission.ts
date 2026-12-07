import type { Db } from "../db/get-db"
import {
	canChangeMatch,
	canEditPlayer,
	canRunTournament,
	type Verdict,
	type Viewer,
} from "../domain/permissions"
import { matchFactsOf, withAccount } from "../services/permit"
import type { Snapshot } from "./snapshots"

type ChangeFacts = {
	entity: string
	entityId: string
	before: unknown
	after: unknown
}

const ALLOW = { ok: true } as const

const snapshotsOf = (row: ChangeFacts) =>
	[row.before, row.after].filter(
		(snapshot): snapshot is Snapshot => snapshot !== null,
	)

// A merge moves seats from one player to another, so both appear in its seat rows.
const playerIdsOf = (row: ChangeFacts) =>
	row.entity === "player"
		? [
				...new Set([
					row.entityId,
					...snapshotsOf(row).flatMap((snapshot) =>
						snapshot.entity === "player"
							? (snapshot.rows.matchPlayer ?? []).map((seat) => seat.playerId)
							: [],
					),
				]),
			]
		: []

type UndoVerdictParams = {
	viewer: Viewer
	row: ChangeFacts
	accounts: Set<string>
	now: number
}

// Undo is allowed to whoever could make the change itself, judged on the record before and after it.
export const undoVerdict = ({
	viewer,
	row,
	accounts,
	now,
}: UndoVerdictParams): Verdict => {
	const verdicts: Verdict[] = snapshotsOf(row).flatMap((snapshot) => {
		if (snapshot.entity === "match") {
			return [canChangeMatch({ viewer, match: matchFactsOf(snapshot), now })]
		}
		if (snapshot.entity === "tournament") {
			return [
				canRunTournament({ viewer, tournament: snapshot.rows.tournament[0] }),
			]
		}
		return []
	})
	for (const id of playerIdsOf(row)) {
		verdicts.push(
			canEditPlayer({ viewer, player: { id, hasAccount: accounts.has(id) } }),
		)
	}
	return verdicts.find((verdict) => !verdict.ok) ?? ALLOW
}

type AccountsForParams = { db: Db; rows: ChangeFacts[] }

export const accountsFor = ({ db, rows }: AccountsForParams) =>
	withAccount({ db, playerIds: [...new Set(rows.flatMap(playerIdsOf))] })
