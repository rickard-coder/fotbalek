import { and, inArray, isNull, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { entrantLabel } from "../domain/entrant-label"
import { Refusal } from "../refusal"

type CheckEntrantPlayersParams = {
	db: Db
	mode: "1v1" | "2v2"
	entrants: string[][]
	taken?: string[]
}

export const TOO_FEW_ENTRANTS =
	"A tournament needs at least two players or pairs."

const ENTRANT_SIZES = { "1v1": 1, "2v2": 2 }

const WRONG_SIZE = {
	"1v1": "In a 1v1 tournament everyone plays alone.",
	"2v2": "In a 2v2 tournament everyone plays in a pair.",
}

export const checkEntrantPlayers = async ({
	db,
	mode,
	entrants,
	taken = [],
}: CheckEntrantPlayersParams) => {
	if (entrants.some((players) => players.length !== ENTRANT_SIZES[mode])) {
		throw new Refusal(400, WRONG_SIZE[mode])
	}
	const playerIds = entrants.flat()
	if (
		new Set([...playerIds, ...taken]).size !==
		playerIds.length + taken.length
	) {
		throw new Refusal(400, "A player can be in a tournament only once.")
	}
	const [found, entered] = await db.batch([
		db
			.select({ id: player.id, name: player.name })
			.from(player)
			.where(
				and(
					inArray(player.id, playerIds),
					isNull(player.hiddenAt),
					isNull(player.deletedAt),
				),
			),
		// Players already in the tournament, so a label tells namesakes apart.
		db
			.select({ name: player.name })
			.from(player)
			.where(
				sql`${player.id} in (select value from json_each(${JSON.stringify(taken)}))`,
			),
	])
	if (found.length !== playerIds.length) {
		throw new Refusal(404, "This player doesn't exist.")
	}
	const names = new Map(found.map(({ id, name }) => [id, name]))
	const among = [...found, ...entered].map(({ name }) => name)
	return entrants.map((players) =>
		entrantLabel({ names: players.map((id) => names.get(id)!), among }),
	)
}
