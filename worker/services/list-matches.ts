import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change, match, matchPlayer, player } from "../db/schema"
import { Refusal } from "../refusal"
import { MATCH_MISSING } from "./get-finished-match"
import { idInput } from "./input-bounds"
import { olderThan } from "./older-than"

export const listMatchesInput = z.object({
	mode: z.enum(match.mode.enumValues).optional(),
	tournamentId: idInput.optional(),
	tournament: z.literal("any").optional(),
	before: z.coerce.number().int().positive().optional(),
	beforeCreatedAt: z.coerce.number().int().nonnegative().optional(),
	beforeId: idInput.optional(),
})

export type ListMatchesInput = z.infer<typeof listMatchesInput>
// The signed-in viewer, if any, so each match can say whether they logged it.
type ForViewer = { viewerId: string | null }
type ListMatchesParams = ListMatchesInput & ForViewer & { db: Db }
type GetMatchParams = ForViewer & { db: Db; id: string }
type WithPlayersParams = ForViewer & {
	db: Db
	rows: (typeof match.$inferSelect)[]
}

const PAGE_SIZE = 50

const isListed = and(eq(match.status, "finished"), isNull(match.deletedAt))

const withPlayers = async ({ db, rows, viewerId }: WithPlayersParams) => {
	if (rows.length === 0) return []
	const matchIds = rows.map((row) => row.id)
	const [seats, updates] = await db.batch([
		db
			.select({
				matchId: matchPlayer.matchId,
				side: matchPlayer.side,
				id: player.id,
				name: player.name,
				role: matchPlayer.role,
			})
			.from(matchPlayer)
			.innerJoin(player, eq(player.id, matchPlayer.playerId))
			.where(inArray(matchPlayer.matchId, matchIds))
			.orderBy(matchPlayer.position),
		db
			.selectDistinct({ matchId: change.entityId })
			.from(change)
			.where(
				// An edit that was undone no longer counts.
				and(
					eq(change.entity, "match"),
					eq(change.action, "update"),
					isNull(change.revertedAt),
					inArray(change.entityId, matchIds),
				),
			),
	])
	const edited = new Set(updates.map((update) => update.matchId))
	// Seats come in starting positions, Obrana first; roleSwaps tells the rest.
	const sideOf = (matchId: string, side: "blue" | "orange") =>
		seats
			.filter((seat) => seat.matchId === matchId && seat.side === side)
			.map(({ id, name, role }) => ({ id, name, role }))
	return rows.map((row) => ({
		id: row.id,
		mode: row.mode,
		scoreBlue: row.scoreBlue,
		scoreOrange: row.scoreOrange,
		playedAt: row.playedAt,
		createdAt: row.createdAt,
		durationMs: row.durationMs,
		tournamentId: row.tournamentId,
		mine: viewerId !== null && row.createdBy === viewerId,
		version: row.version,
		blue: sideOf(row.id, "blue"),
		orange: sideOf(row.id, "orange"),
		roleSwaps: row.roleSwaps,
		edited: edited.has(row.id),
	}))
}

export const listMatches = async (params: ListMatchesParams) => {
	const { db, viewerId, mode, tournamentId, tournament } = params
	const rows = await db
		.select()
		.from(match)
		.where(
			and(
				isListed,
				mode === undefined ? undefined : eq(match.mode, mode),
				tournamentId === undefined
					? undefined
					: eq(match.tournamentId, tournamentId),
				tournament === "any" ? isNotNull(match.tournamentId) : undefined,
				olderThan([
					{ column: match.playedAt, value: params.before },
					{ column: match.createdAt, value: params.beforeCreatedAt },
					{ column: match.id, value: params.beforeId },
				]),
			),
		)
		// Matches logged with the same time come newest entered first.
		.orderBy(desc(match.playedAt), desc(match.createdAt), desc(match.id))
		.limit(PAGE_SIZE)
	return withPlayers({ db, rows, viewerId })
}

export const getMatch = async ({ db, id, viewerId }: GetMatchParams) => {
	const rows = await db
		.select()
		.from(match)
		.where(and(eq(match.id, id), isListed))
	const [found] = await withPlayers({ db, rows, viewerId })
	if (!found) throw new Refusal(404, MATCH_MISSING)
	return found
}
