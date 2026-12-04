import { and, desc, eq, inArray, isNull, type SQL } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer, matchSegment, player } from "../db/schema"
import { playingTimeMs } from "../domain/playing-time"
import { Refusal } from "../refusal"
import { MATCH_MISSING } from "./get-finished-match"

type LoadLiveParams = { db: Db; which: SQL }
type ListLiveMatchesParams = { db: Db }
type GetLiveMatchParams = { db: Db; id: string }

const loadLive = async ({ db, which }: LoadLiveParams) => {
	const shown = and(isNull(match.deletedAt), which)
	const shownIds = db.select({ id: match.id }).from(match).where(shown)
	const [rows, seats, segments] = await db.batch([
		db.select().from(match).where(shown).orderBy(desc(match.updatedAt)),
		db
			.select({
				matchId: matchPlayer.matchId,
				side: matchPlayer.side,
				id: player.id,
				name: player.name,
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
	])
	const now = Date.now()
	const sideOf = (matchId: string, side: "blue" | "orange") =>
		seats
			.filter((seat) => seat.matchId === matchId && seat.side === side)
			.map(({ id, name }) => ({ id, name }))
	return rows.map((row) => ({
		id: row.id,
		mode: row.mode,
		status: row.status,
		scoreBlue: row.scoreBlue,
		scoreOrange: row.scoreOrange,
		goalLog: row.goalLog,
		lastScoreAt: row.lastScoreAt,
		playingTimeMs: playingTimeMs({
			segments: segments.filter((segment) => segment.matchId === row.id),
			now,
		}),
		tournamentId: row.tournamentId,
		blueEntrantId: row.blueEntrantId,
		orangeEntrantId: row.orangeEntrantId,
		version: row.version,
		blue: sideOf(row.id, "blue"),
		orange: sideOf(row.id, "orange"),
	}))
}

export const listLiveMatches = async ({ db }: ListLiveMatchesParams) => {
	const unfinished = await loadLive({
		db,
		which: inArray(match.status, ["live", "paused"]),
	})
	return {
		running: unfinished.find((live) => live.status === "live") ?? null,
		paused: unfinished.filter((live) => live.status === "paused"),
	}
}

export const getLiveMatch = async ({ db, id }: GetLiveMatchParams) => {
	const [found] = await loadLive({ db, which: eq(match.id, id) })
	if (!found) throw new Refusal(404, MATCH_MISSING)
	return found
}
