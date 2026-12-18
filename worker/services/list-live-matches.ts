import { and, desc, eq, inArray, isNull, type SQL } from "drizzle-orm"
import type { Db } from "../db/get-db"
import {
	match,
	matchPlayer,
	matchSegment,
	player,
	tournament,
} from "../db/schema"
import { playingTimeMs } from "../domain/playing-time"
import { currentRole, type Side } from "../domain/positions"
import { Refusal } from "../refusal"
import { finishStuckMatches } from "./finish-stuck-matches"
import { hasWinner } from "./finish-won-match"
import { MATCH_MISSING } from "./get-finished-match"
import { loadRanking } from "./list-leaderboard"
import { playerRatingChanges } from "./rating-changes"

// The signed-in viewer, if any, so each match can say whether they started it.
type ForViewer = { viewerId: string | null }
type LoadLiveParams = ForViewer & { db: Db; which: SQL }
type ListLiveMatchesParams = ForViewer & { db: Db }
type GetLiveMatchParams = ForViewer & { db: Db; id: string }
type LiveRow = typeof match.$inferSelect

const loadLive = async ({ db, which, viewerId }: LoadLiveParams) => {
	const shown = and(isNull(match.deletedAt), which)
	const shownIds = db.select({ id: match.id }).from(match).where(shown)
	const [rows, seats, segments, tournaments] = await db.batch([
		db.select().from(match).where(shown).orderBy(desc(match.updatedAt)),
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
			.where(inArray(matchPlayer.matchId, shownIds))
			.orderBy(matchPlayer.position),
		db
			.select({
				matchId: matchSegment.matchId,
				startedAt: matchSegment.startedAt,
				endedAt: matchSegment.endedAt,
			})
			.from(matchSegment)
			.where(inArray(matchSegment.matchId, shownIds)),
		db
			.select({ id: tournament.id, name: tournament.name })
			.from(tournament)
			.where(
				and(
					isNull(tournament.deletedAt),
					inArray(
						tournament.id,
						db.select({ id: match.tournamentId }).from(match).where(shown),
					),
				),
			),
	])
	// Only a finished match has moved the ratings.
	const ranking = rows.some((row) => row.status === "finished")
		? await loadRanking({ db })
		: null
	const now = Date.now()
	// Each seat shows the position held now, Obrana first, so a rematch starts
	// from where the match ended.
	const sideOf = (row: LiveRow, side: Side) =>
		seats
			.filter((seat) => seat.matchId === row.id && seat.side === side)
			.map(({ id, name, role }) => ({
				id,
				name,
				role: role && currentRole({ role, side, swaps: row.roleSwaps }),
			}))
			.toSorted(
				(a, b) => Number(a.role === "attack") - Number(b.role === "attack"),
			)
	return rows.map((row) => {
		const blue = sideOf(row, "blue")
		const orange = sideOf(row, "orange")
		return {
			id: row.id,
			mode: row.mode,
			status: row.status,
			mine: viewerId !== null && row.createdBy === viewerId,
			scoreBlue: row.scoreBlue,
			scoreOrange: row.scoreOrange,
			goalLog: row.goalLog,
			roleSwaps: row.roleSwaps,
			lastScoreAt: row.lastScoreAt,
			playingTimeMs: playingTimeMs({
				segments: segments.filter((segment) => segment.matchId === row.id),
				now,
			}),
			tournamentId: row.tournamentId,
			tournament:
				tournaments.find((held) => held.id === row.tournamentId) ?? null,
			blueEntrantId: row.blueEntrantId,
			orangeEntrantId: row.orangeEntrantId,
			version: row.version,
			blue,
			orange,
			// Each player's rating before and after, in the order shown above.
			ratingChanges:
				ranking && row.status === "finished"
					? playerRatingChanges({
							ranking,
							match: {
								id: row.id,
								mode: row.mode,
								blue: blue.map((seat) => seat.id),
								orange: orange.map((seat) => seat.id),
							},
						})
					: null,
		}
	})
}

const loadSettled = async (params: LoadLiveParams) => {
	const { db } = params
	const loaded = await loadLive(params)
	const stuck = loaded
		.filter((live) => live.status !== "finished" && hasWinner(live))
		.map((live) => live.id)
	if (stuck.length === 0) return loaded
	await finishStuckMatches({ db, ids: stuck })
	return loadLive(params)
}

export const listLiveMatches = async ({
	db,
	viewerId,
}: ListLiveMatchesParams) => {
	const unfinished = await loadSettled({
		db,
		viewerId,
		which: inArray(match.status, ["live", "paused"]),
	})
	return {
		running: unfinished.find((live) => live.status === "live") ?? null,
		paused: unfinished.filter((live) => live.status === "paused"),
	}
}

export const getLiveMatch = async ({
	db,
	id,
	viewerId,
}: GetLiveMatchParams) => {
	const [found] = await loadSettled({ db, viewerId, which: eq(match.id, id) })
	if (!found) throw new Refusal(404, MATCH_MISSING)
	return found
}
