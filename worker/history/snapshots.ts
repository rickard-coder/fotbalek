import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer, matchSegment, player } from "../db/schema"
import { bumpVersion } from "./bump-version"
import {
	type EntrantRow,
	restoreTournament,
	type TournamentSnapshot,
	tournamentSnapshot,
} from "./tournament-snapshot"

type Unversioned<Row> = Omit<Row, "version">

export type MatchPlayerRow = typeof matchPlayer.$inferSelect

export type MatchSnapshot = {
	entity: "match"
	version: number
	rows: {
		match: [Unversioned<typeof match.$inferSelect>]
		matchPlayer: MatchPlayerRow[]
		matchSegment: (typeof matchSegment.$inferSelect)[]
	}
}

export type PlayerSnapshot = {
	entity: "player"
	version: number
	rows: {
		player: [Unversioned<typeof player.$inferSelect>]
		matchPlayer?: MatchPlayerRow[]
		entrant?: EntrantRow[]
	}
}

export type Snapshot = MatchSnapshot | PlayerSnapshot | TournamentSnapshot

type SnapshotOfParams<Entity extends Snapshot["entity"]> = {
	db: Db
	entity: Entity
	id: string
}
type LoadSnapshotParams = { db: Db; id: string }
type RestoreParams<Of extends Snapshot> = {
	db: Db
	snapshot: Of
	from: number
}

const ROWS_PER_INSERT = 20

const chunksOf = <Row>(rows: Row[]) =>
	Array.from({ length: Math.ceil(rows.length / ROWS_PER_INSERT) }, (_, index) =>
		rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT),
	)

const matchSnapshot = async ({ db, id }: LoadSnapshotParams) => {
	const [rows, players, segments] = await db.batch([
		db.select().from(match).where(eq(match.id, id)),
		db
			.select()
			.from(matchPlayer)
			.where(eq(matchPlayer.matchId, id))
			.orderBy(matchPlayer.side, matchPlayer.position),
		db
			.select()
			.from(matchSegment)
			.where(eq(matchSegment.matchId, id))
			.orderBy(matchSegment.startedAt),
	])
	const [found] = rows
	if (!found) return undefined
	const { version, ...row } = found
	return {
		entity: "match",
		version,
		rows: { match: [row], matchPlayer: players, matchSegment: segments },
	} satisfies MatchSnapshot
}

const playerSnapshot = async ({ db, id }: LoadSnapshotParams) => {
	const found = await db.select().from(player).where(eq(player.id, id)).get()
	if (!found) return undefined
	const { version, ...row } = found
	return {
		entity: "player",
		version,
		rows: { player: [row] },
	} satisfies PlayerSnapshot
}

const LOADERS = {
	match: matchSnapshot,
	player: playerSnapshot,
	tournament: tournamentSnapshot,
}

export const isSnapshotEntity = (
	entity: string,
): entity is Snapshot["entity"] => Object.hasOwn(LOADERS, entity)

export const snapshotOf = <Entity extends Snapshot["entity"]>({
	db,
	entity,
	id,
}: SnapshotOfParams<Entity>) =>
	LOADERS[entity]({ db, id }) as Promise<
		Extract<Snapshot, { entity: Entity }> | undefined
	>

const restoreMatch = ({ db, snapshot, from }: RestoreParams<MatchSnapshot>) => {
	const [{ id, ...row }] = snapshot.rows.match
	return [
		db
			.update(match)
			.set({
				...row,
				// Snapshots from before migration 0005 have no swaps; seats inserted
				// without a role get null.
				roleSwaps: row.roleSwaps ?? [],
				version: bumpVersion({
					column: match.version,
					from,
					to: snapshot.version,
				}),
			})
			.where(eq(match.id, id)),
		db.delete(matchPlayer).where(eq(matchPlayer.matchId, id)),
		...chunksOf(snapshot.rows.matchPlayer).map((rows) =>
			db.insert(matchPlayer).values(rows),
		),
		db.delete(matchSegment).where(eq(matchSegment.matchId, id)),
		...chunksOf(snapshot.rows.matchSegment).map((rows) =>
			db.insert(matchSegment).values(rows),
		),
	]
}

const restorePlayer = ({
	db,
	snapshot,
	from,
}: RestoreParams<PlayerSnapshot>) => {
	const [{ id, ...row }] = snapshot.rows.player
	return [
		db
			.update(player)
			.set({
				...row,
				version: bumpVersion({
					column: player.version,
					from,
					to: snapshot.version,
				}),
			})
			.where(eq(player.id, id)),
	]
}

export const restoreSnapshot = ({
	db,
	snapshot,
	from,
}: RestoreParams<Snapshot>) => {
	switch (snapshot.entity) {
		case "match":
			return restoreMatch({ db, snapshot, from })
		case "player":
			return restorePlayer({ db, snapshot, from })
		case "tournament":
			return restoreTournament({ db, snapshot, from })
	}
}
