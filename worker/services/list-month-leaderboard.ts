import { z } from "zod"
import type { Db } from "../db/get-db"
import { EARLIEST_PLAYED_AT } from "../domain/played-at"
import { leagueInput, loadRanking } from "./list-leaderboard"

const DAY_MS = 24 * 60 * 60 * 1000

// The month starts at midnight on the 1st in Prague; the client sends it, so
// the month it names and the one counted are the same.
export const monthInput = leagueInput.extend({
	since: z.coerce
		.number()
		.int()
		.min(EARLIEST_PLAYED_AT)
		.refine((since) => since <= Date.now() + DAY_MS),
})

type ListMonthLeaderboardParams = z.infer<typeof monthInput> & { db: Db }

type Tally = { gain: number; won: number; lost: number }

// The league's matches since the 1st: what each player gained in them, from the
// ranking's own deltas, so the month adds up to the same numbers as the season.
export const listMonthLeaderboard = async ({
	db,
	mode,
	since,
}: ListMonthLeaderboardParams) => {
	const { matches, deltas, rows } = (await loadRanking({ db })).leagues[mode]
	const ranked = new Set(rows.map((row) => row.playerId))
	// A match of only hidden players adds no row, so it isn't counted either.
	const inMonth = matches.filter(
		(found) =>
			found.playedAt >= since &&
			[...found.blue, ...found.orange].some((id) => ranked.has(id)),
	)
	const tallies = new Map<string, Tally>()
	for (const found of inMonth) {
		const blueWon = found.scoreBlue > found.scoreOrange
		const sides = [
			{ team: found.blue, won: blueWon },
			{ team: found.orange, won: !blueWon },
		]
		for (const { team, won } of sides) {
			for (const playerId of team) {
				const tally = tallies.get(playerId) ?? { gain: 0, won: 0, lost: 0 }
				tallies.set(playerId, {
					gain: tally.gain + (deltas.get(found.id)?.get(playerId) ?? 0),
					won: tally.won + (won ? 1 : 0),
					lost: tally.lost + (won ? 0 : 1),
				})
			}
		}
	}
	const monthRows = rows
		.flatMap((row) => {
			const tally = tallies.get(row.playerId)
			if (!tally) return []
			return [
				{
					playerId: row.playerId,
					name: row.name,
					initials: row.initials,
					gain: Math.round(tally.gain),
					won: tally.won,
					lost: tally.lost,
					rating: row.rating,
				},
			]
		})
		.toSorted(
			(x, y) =>
				y.gain - x.gain || y.won - x.won || x.name.localeCompare(y.name, "cs"),
		)
		.map((row, index) => ({ rank: index + 1, ...row }))
	return {
		rows: monthRows,
		matchCount: inMonth.length,
		idle: rows
			.filter((row) => !tallies.has(row.playerId))
			.map((row) => row.name),
	}
}
