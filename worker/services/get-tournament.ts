import type { Db } from "../db/get-db"
import { loadTournament } from "./load-tournament"

type GetTournamentParams = { db: Db; id: string }

export const getTournament = async ({ db, id }: GetTournamentParams) => {
	const { snapshot, entrants, progress } = await loadTournament({ db, id })
	const [row] = snapshot.rows.tournament
	const labels = new Map(entrants.map((listed) => [listed.id, listed.label]))
	const sideOf = (entrantId: string) => ({
		entrantId,
		label: labels.get(entrantId) ?? "",
	})
	return {
		tournament: {
			id: row.id,
			name: row.name,
			format: row.format,
			mode: row.mode,
			bracketOrder: row.bracketOrder,
			createdAt: row.createdAt,
			version: snapshot.version,
			bracketStarted: progress.bracketStarted,
			finished: progress.finished,
		},
		entrants: entrants.map(
			({ id, label, players, seed, removedAt, withdrawnAt }) => ({
				id,
				label,
				players,
				seed,
				removedAt,
				withdrawnAt,
			}),
		),
		standings: progress.standings.map((standing) => ({
			...standing,
			label: labels.get(standing.entrantId) ?? "",
		})),
		schedule: {
			played: progress.results.map((played) => ({
				matchId: played.id,
				stage: played.stage,
				round: played.bracketRound,
				slot: played.bracketSlot,
				blue: sideOf(played.blueEntrantId),
				orange: sideOf(played.orangeEntrantId),
				scoreBlue: played.scoreBlue,
				scoreOrange: played.scoreOrange,
				playedAt: played.playedAt,
			})),
			upcoming: progress.pending.map(
				({ blueEntrantId, orangeEntrantId, ...pairing }) => ({
					stage: pairing.stage,
					round: pairing.round,
					slot: pairing.slot,
					blue: sideOf(blueEntrantId),
					orange: sideOf(orangeEntrantId),
					inProgress: pairing.inProgress,
				}),
			),
		},
		bracket: progress.bracket,
		groupProgress: progress.groupProgress,
	}
}
