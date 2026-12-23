import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { change, match, matchPlayer, player } from "../db/schema"
import { Refusal } from "../refusal"
import { MATCH_MISSING } from "./get-finished-match"
import { idInput } from "./input-bounds"
import { loadRanking, type Ranking } from "./list-leaderboard"
import { olderThan } from "./older-than"
import { matchRatingChange } from "./rating-changes"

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
// A ranking the caller already asked for, so one request loads it once.
type SharedRanking = { ranking?: Promise<Ranking> }
type LastMatchParams = { db: Db; ranking: Promise<Ranking> }
type WithPlayersParams = ForViewer &
	SharedRanking & {
		db: Db
		rows: (typeof match.$inferSelect)[]
	}

const PAGE_SIZE = 50

const isListed = and(eq(match.status, "finished"), isNull(match.deletedAt))

const withPlayers = async (params: WithPlayersParams) => {
	const { db, rows, viewerId } = params
	if (rows.length === 0) return []
	const matchIds = rows.map((row) => row.id)
	const batch = db.batch([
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
	// The ranking's version check runs alongside the seats, not after them.
	const [[seats, updates], ranking] = await Promise.all([
		batch,
		params.ranking ?? loadRanking({ db }),
	])
	const edited = new Set(updates.map((update) => update.matchId))
	// Seats come in starting positions, Defense first; roleSwaps tells the rest.
	const sideOf = (matchId: string, side: "blue" | "orange") =>
		seats
			.filter((seat) => seat.matchId === matchId && seat.side === side)
			.map(({ id, name, role }) => ({ id, name, role }))
	return rows.map((row) => {
		const blue = sideOf(row.id, "blue")
		const orange = sideOf(row.id, "orange")
		return {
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
			blue,
			orange,
			roleSwaps: row.roleSwaps,
			edited: edited.has(row.id),
			ratingChange: matchRatingChange({
				ranking,
				match: {
					id: row.id,
					mode: row.mode,
					blue: blue.map((seat) => seat.id),
					orange: orange.map((seat) => seat.id),
				},
			}),
		}
	})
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

// The newest finished match outside tournaments, for a rematch from the home
// page; its seats in starting positions, Defense first.
export const getLastMatch = async ({ db, ranking }: LastMatchParams) => {
	const rows = await db
		.select()
		.from(match)
		.where(and(isListed, isNull(match.tournamentId)))
		.orderBy(desc(match.playedAt), desc(match.createdAt), desc(match.id))
		.limit(1)
	const [found] = await withPlayers({ db, rows, viewerId: null, ranking })
	if (!found) return null
	const { id, mode, playedAt, scoreBlue, scoreOrange } = found
	const { blue, orange, roleSwaps, ratingChange } = found
	// Hiding a player logs a change, so the ranking's visible players are current.
	const { visible } = await ranking
	const seated = [...blue, ...orange]
	return {
		id,
		mode,
		playedAt,
		scoreBlue,
		scoreOrange,
		blue,
		orange,
		roleSwaps,
		ratingChange,
		// A hidden player can no longer be seated, so no rematch is offered.
		rematchable: seated.every((seat) =>
			visible.some((shown) => shown.id === seat.id),
		),
	}
}
