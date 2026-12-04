import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import type {
	EntrantRow,
	TournamentSnapshot,
} from "../history/tournament-snapshot"
import { Refusal } from "../refusal"
import { TOO_FEW_ENTRANTS } from "./check-entrant-players"
import { BRACKET_STARTED, loadTournaments } from "./load-tournament"
import { FORMAT_LOCKED } from "./update-tournament"

type CheckTournamentRestoreParams = {
	db: Db
	current: TournamentSnapshot
	restored: TournamentSnapshot
}

const entrantsKey = (entrants: EntrantRow[]) =>
	entrants
		.map((listed) =>
			[
				listed.id,
				listed.playerAId,
				listed.playerBId,
				listed.removedAt === null,
				listed.withdrawnAt === null,
			].join(),
		)
		.toSorted()
		.join(";")

export const checkTournamentRestore = async ({
	db,
	current,
	restored,
}: CheckTournamentRestoreParams) => {
	const [now] = current.rows.tournament
	const [next] = restored.rows.tournament
	if (next.deletedAt !== null) return
	const [loaded] = await loadTournaments({
		db,
		which: eq(tournament.id, now.id),
	})
	if (!loaded) return
	if (next.format !== now.format && loaded.matches.length > 0) {
		throw new Refusal(409, FORMAT_LOCKED)
	}
	const reseeded =
		entrantsKey(restored.rows.entrant) !== entrantsKey(current.rows.entrant) ||
		JSON.stringify(next.bracketOrder) !== JSON.stringify(now.bracketOrder)
	if (reseeded && loaded.progress.bracketStarted) {
		throw new Refusal(409, BRACKET_STARTED)
	}
	const staying = restored.rows.entrant.filter(
		(listed) => listed.removedAt === null,
	)
	if (staying.length < 2) throw new Refusal(400, TOO_FEW_ENTRANTS)
}
