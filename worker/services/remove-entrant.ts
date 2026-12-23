import type { Db } from "../db/get-db"
import { canRunTournament } from "../domain/permissions"
import { Refusal } from "../refusal"
import { TOO_FEW_ENTRANTS } from "./check-entrant-players"
import { loadTournament } from "./load-tournament"
import { type Acting, permit } from "./permit"
import { saveTournament } from "./save-tournament"

type RemoveEntrantParams = {
	db: Db
	actor: Acting
	id: string
	entrantId: string
}

export const removeEntrant = async ({
	db,
	actor,
	id,
	entrantId,
}: RemoveEntrantParams) => {
	const { snapshot, entrants, progress } = await loadTournament({ db, id })
	permit(
		canRunTournament({
			viewer: actor,
			tournament: snapshot.rows.tournament[0],
		}),
	)
	const staying = entrants.filter((listed) => listed.removedAt === null)
	const leaving = staying.find(
		(listed) => listed.id === entrantId && listed.withdrawnAt === null,
	)
	if (!leaving) throw new Refusal(404, "They aren't in this tournament.")
	if (!progress.bracketStarted && staying.length <= 2) {
		throw new Refusal(400, TOO_FEW_ENTRANTS)
	}
	const [row] = snapshot.rows.tournament
	const now = Date.now()
	const { version } = await saveTournament({
		db,
		actor,
		action: "remove-entrant",
		summary: `Tournament ${row.name}: removed ${leaving.label}`,
		snapshot,
		changes: progress.bracketStarted
			? {}
			: {
					bracketOrder:
						row.format === "knockout" && row.bracketOrder
							? row.bracketOrder.filter((seed) => seed !== entrantId)
							: null,
				},
		entrants: snapshot.rows.entrant.map((listed) =>
			listed.id !== entrantId
				? listed
				: progress.bracketStarted
					? { ...listed, withdrawnAt: now }
					: { ...listed, removedAt: now },
		),
	})
	return { version }
}
