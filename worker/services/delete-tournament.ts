import type { Db } from "../db/get-db"
import type { Actor } from "../history/record-change"
import { loadTournament } from "./load-tournament"
import { saveTournament } from "./save-tournament"

type DeleteTournamentParams = { db: Db; actor: Actor; id: string }

export const deleteTournament = async ({
	db,
	actor,
	id,
}: DeleteTournamentParams) => {
	const { snapshot } = await loadTournament({ db, id })
	const { changeId } = await saveTournament({
		db,
		actor,
		action: "delete",
		summary: `Smazán turnaj ${snapshot.rows.tournament[0].name}`,
		snapshot,
		changes: { deletedAt: Date.now() },
	})
	return { changeId }
}
