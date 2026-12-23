import type { Db } from "../db/get-db"
import { canRunTournament } from "../domain/permissions"
import { loadTournament } from "./load-tournament"
import { type Acting, permit } from "./permit"
import { saveTournament } from "./save-tournament"

type DeleteTournamentParams = { db: Db; actor: Acting; id: string }

export const deleteTournament = async ({
	db,
	actor,
	id,
}: DeleteTournamentParams) => {
	const { snapshot } = await loadTournament({ db, id })
	permit(
		canRunTournament({
			viewer: actor,
			tournament: snapshot.rows.tournament[0],
		}),
	)
	const { changeId } = await saveTournament({
		db,
		actor,
		action: "delete",
		summary: `Deleted tournament ${snapshot.rows.tournament[0].name}`,
		snapshot,
		changes: { deletedAt: Date.now() },
	})
	return { changeId }
}
