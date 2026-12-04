import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, player, tournament } from "../db/schema"
import type { Snapshot } from "./snapshots"

type EntityRef = { entity: string; entityId: string }
type VersionsOfParams = { db: Db; refs: EntityRef[] }
type KeyedParams = {
	entity: Snapshot["entity"]
	rows: { id: string; version: number }[]
}

export const versionKey = ({ entity, entityId }: EntityRef) =>
	`${entity}:${entityId}`

const keyed = ({ entity, rows }: KeyedParams) =>
	rows.map(
		({ id, version }) =>
			[versionKey({ entity, entityId: id }), version] as const,
	)

export const versionsOf = async ({ db, refs }: VersionsOfParams) => {
	const idsOf = (entity: Snapshot["entity"]) => [
		...new Set(
			refs.filter((ref) => ref.entity === entity).map((ref) => ref.entityId),
		),
	]
	const [matches, players, tournaments] = await db.batch([
		db
			.select({ id: match.id, version: match.version })
			.from(match)
			.where(inArray(match.id, idsOf("match"))),
		db
			.select({ id: player.id, version: player.version })
			.from(player)
			.where(inArray(player.id, idsOf("player"))),
		db
			.select({ id: tournament.id, version: tournament.version })
			.from(tournament)
			.where(inArray(tournament.id, idsOf("tournament"))),
	])
	return new Map([
		...keyed({ entity: "match", rows: matches }),
		...keyed({ entity: "player", rows: players }),
		...keyed({ entity: "tournament", rows: tournaments }),
	])
}
