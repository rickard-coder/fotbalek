import { and, eq, isNull, notExists, notInArray, or } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { entrant, match, tournament } from "../db/schema"
import { bumpVersion } from "./bump-version"

export type EntrantRow = typeof entrant.$inferSelect
export type TournamentRow = Omit<typeof tournament.$inferSelect, "version">

export type TournamentSnapshot = {
	entity: "tournament"
	version: number
	rows: { tournament: [TournamentRow]; entrant: EntrantRow[] }
}

type TournamentSnapshotParams = { db: Db; id: string }
type RestoreTournamentParams = {
	db: Db
	snapshot: TournamentSnapshot
	from: number
}

export const tournamentSnapshot = async ({
	db,
	id,
}: TournamentSnapshotParams) => {
	const [rows, entrants] = await db.batch([
		db.select().from(tournament).where(eq(tournament.id, id)),
		db
			.select()
			.from(entrant)
			.where(eq(entrant.tournamentId, id))
			.orderBy(entrant.seed),
	])
	const [found] = rows
	if (!found) return undefined
	const { version, ...row } = found
	return {
		entity: "tournament",
		version,
		rows: { tournament: [row], entrant: entrants },
	} satisfies TournamentSnapshot
}

export const restoreTournament = ({
	db,
	snapshot,
	from,
}: RestoreTournamentParams) => {
	const [{ id, ...row }] = snapshot.rows.tournament
	const dropped = and(
		eq(entrant.tournamentId, id),
		notInArray(
			entrant.id,
			snapshot.rows.entrant.map((kept) => kept.id),
		),
	)
	return [
		db
			.update(tournament)
			.set({
				...row,
				version: bumpVersion({
					column: tournament.version,
					from,
					to: snapshot.version,
				}),
			})
			.where(eq(tournament.id, id)),
		...snapshot.rows.entrant.map(({ id: entrantId, ...fields }) =>
			db
				.insert(entrant)
				.values({ id: entrantId, ...fields })
				.onConflictDoUpdate({ target: entrant.id, set: fields }),
		),
		// A match still points at a dropped entrant, so it is marked removed; only unplayed ones can go.
		db
			.update(entrant)
			.set({ removedAt: Date.now() })
			.where(and(dropped, isNull(entrant.removedAt))),
		db.delete(entrant).where(
			and(
				dropped,
				notExists(
					db
						.select({ id: match.id })
						.from(match)
						.where(
							or(
								eq(match.blueEntrantId, entrant.id),
								eq(match.orangeEntrantId, entrant.id),
							),
						),
				),
			),
		),
	]
}
