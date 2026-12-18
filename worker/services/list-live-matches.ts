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

type LoadLiveParams = { db: Db; which: SQL }
type ListLiveMatchesParams = { db: Db }
type GetLiveMatchParams = { db: Db; id: string }
type LiveRow = typeof match.$inferSelect

const loadLive = async ({ db, which }: LoadLiveParams) => {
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
	return rows.map((row) => ({
		id: row.id,
		mode: row.mode,
		status: row.status,
		createdBy: row.createdBy,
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
		blue: sideOf(row, "blue"),
		orange: sideOf(row, "orange"),
	}))
}

const loadSettled = async ({ db, which }: LoadLiveParams) => {
	const loaded = await loadLive({ db, which })
	const stuck = loaded
		.filter((live) => live.status !== "finished" && hasWinner(live))
		.map((live) => live.id)
	if (stuck.length === 0) return loaded
	await finishStuckMatches({ db, ids: stuck })
	return loadLive({ db, which })
}

export const listLiveMatches = async ({ db }: ListLiveMatchesParams) => {
	const unfinished = await loadSettled({
		db,
		which: inArray(match.status, ["live", "paused"]),
	})
	return {
		running: unfinished.find((live) => live.status === "live") ?? null,
		paused: unfinished.filter((live) => live.status === "paused"),
	}
}

export const getLiveMatch = async ({ db, id }: GetLiveMatchParams) => {
	const [found] = await loadSettled({ db, which: eq(match.id, id) })
	if (!found) throw new Refusal(404, MATCH_MISSING)
	return found
}
