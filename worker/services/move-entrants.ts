import { eq, inArray, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, tournament } from "../db/schema"
import type { EntrantRow } from "../history/tournament-snapshot"

type RepointEntrantsParams = { rows: EntrantRow[]; from: string; to: string }
type MoveEntrantsParams = { db: Db; rows: EntrantRow[] }

export const repointEntrants = ({ rows, from, to }: RepointEntrantsParams) =>
	rows.map((row) => ({
		...row,
		playerAId: row.playerAId === from ? to : row.playerAId,
		playerBId: row.playerBId === from ? to : row.playerBId,
	}))

export const moveEntrants = ({ db, rows }: MoveEntrantsParams) => [
	...rows.map(({ id, playerAId, playerBId }) =>
		db.update(entrant).set({ playerAId, playerBId }).where(eq(entrant.id, id)),
	),
	db
		.update(tournament)
		.set({ version: sql`${tournament.version} + 1` })
		.where(
			inArray(tournament.id, [...new Set(rows.map((row) => row.tournamentId))]),
		),
]
