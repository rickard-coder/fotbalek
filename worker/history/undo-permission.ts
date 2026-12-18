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

// What the undo rule reads from one side of a change, so a list of changes
// need not load whole snapshots. A player's ids are the seats a merge moved.
export type SnapshotFacts =
	| {
			entity: "match"
			createdBy: string
			playedAt: number
			createdAt: number
			playerIds: string[]
	  }
	| { entity: "tournament"; createdBy: string }
	| { entity: "player"; playerIds: string[] }

export type ChangeFacts = {
	entity: string
	entityId: string
	before: SnapshotFacts | null
	after: SnapshotFacts | null
}

type StoredChange = {
	entity: string
	entityId: string
	before: unknown
	after: unknown
}

export const snapshotFacts = (
	snapshot: Snapshot | null,
): SnapshotFacts | null => {
	if (snapshot === null) return null
	if (snapshot.entity === "match") {
		return { entity: "match", ...matchFactsOf(snapshot) }
	}
	if (snapshot.entity === "tournament") {
		return {
			entity: "tournament",
			createdBy: snapshot.rows.tournament[0].createdBy,
		}
	}
	return {
		entity: "player",
		playerIds: (snapshot.rows.matchPlayer ?? []).map((seat) => seat.playerId),
	}
}

// Only match, player and tournament changes store snapshots; the rest have none.
export const changeFactsOf = (row: StoredChange): ChangeFacts => ({
	entity: row.entity,
	entityId: row.entityId,
	before: snapshotFacts(row.before as Snapshot | null),
	after: snapshotFacts(row.after as Snapshot | null),
})

const ALLOW = { ok: true } as const

const factsOf = (row: ChangeFacts) =>
	[row.before, row.after].filter((facts) => facts !== null)

// A merge moves seats from one player to another, so both appear in its seat rows.
const playerIdsOf = (row: ChangeFacts) =>
	row.entity === "player"
		? [
				...new Set([
					row.entityId,
					...factsOf(row).flatMap((facts) =>
						facts.entity === "player" ? facts.playerIds : [],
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
	const verdicts: Verdict[] = factsOf(row).flatMap((facts) => {
		if (facts.entity === "match") {
			return [canChangeMatch({ viewer, match: facts, now })]
		}
		if (facts.entity === "tournament") {
			return [canRunTournament({ viewer, tournament: facts })]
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
