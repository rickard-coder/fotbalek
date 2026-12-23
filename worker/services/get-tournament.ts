import type { Db } from "../db/get-db"
import type { BracketSlot } from "../domain/bracket"
import { loadTournament } from "./load-tournament"

// The signed-in viewer, if any, so the tournament can say whether they created it.
type GetTournamentParams = { db: Db; id: string; viewerId: string | null }
type Score = { blueEntrantId: string; scoreBlue: number; scoreOrange: number }
type SlotScoresParams = { slot: BracketSlot; played: Score | undefined }

const slotScores = ({ slot, played }: SlotScoresParams) => {
	if (!played) return { scoreA: null, scoreB: null }
	const aPlayedBlue = played.blueEntrantId === slot.a
	return {
		scoreA: aPlayedBlue ? played.scoreBlue : played.scoreOrange,
		scoreB: aPlayedBlue ? played.scoreOrange : played.scoreBlue,
	}
}

export const getTournament = async ({
	db,
	id,
	viewerId,
}: GetTournamentParams) => {
	const { snapshot, entrants, progress } = await loadTournament({ db, id })
	const [row] = snapshot.rows.tournament
	const labels = new Map(entrants.map((listed) => [listed.id, listed.label]))
	const results = new Map(progress.results.map((played) => [played.id, played]))
	const sideOf = (entrantId: string) => ({
		entrantId,
		label: labels.get(entrantId) ?? "",
	})
	const labelOf = (entrantId: string | null) =>
		entrantId === null ? null : (labels.get(entrantId) ?? null)
	return {
		tournament: {
			id: row.id,
			name: row.name,
			format: row.format,
			mode: row.mode,
			mine: viewerId !== null && row.createdBy === viewerId,
			bracketOrder: row.bracketOrder,
			createdAt: row.createdAt,
			version: snapshot.version,
			bracketStarted: progress.bracketStarted,
			finished: progress.finished,
			winner: labelOf(progress.winner),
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
					inProgress: pairing.unfinished !== null,
					matchId: pairing.unfinished?.id ?? null,
					paused: pairing.unfinished?.paused ?? false,
				}),
			),
		},
		bracket: progress.bracket.map((slot) => ({
			...slot,
			...slotScores({
				slot,
				played: slot.matchId === null ? undefined : results.get(slot.matchId),
			}),
		})),
		groupProgress: progress.groupProgress,
	}
}
