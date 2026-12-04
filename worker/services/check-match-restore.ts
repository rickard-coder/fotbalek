import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import type { MatchSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { checkTournamentEdit } from "./check-tournament-edit"
import { loadTournaments } from "./load-tournament"
import { DOES_NOT_FIT, placeInTournament } from "./place-in-tournament"
import { lineupOf } from "./seats-of"

type MatchRow = MatchSnapshot["rows"]["match"][0]
type CheckMatchRestoreParams = {
	db: Db
	current: MatchSnapshot
	restored: MatchSnapshot
}

const placementOf = (row: MatchRow) =>
	row.deletedAt === null && row.tournamentId !== null
		? [
				row.tournamentId,
				row.stage,
				row.bracketRound,
				row.bracketSlot,
				row.blueEntrantId,
				row.orangeEntrantId,
			].join()
		: null

export const checkMatchRestore = async ({
	db,
	current,
	restored,
}: CheckMatchRestoreParams) => {
	const [now] = current.rows.match
	const [next] = restored.rows.match
	await checkTournamentEdit({
		db,
		before: now,
		after: next.deletedAt === null ? next : null,
	})
	const target = placementOf(next)
	if (target === null || next.tournamentId === null) return
	if (target === placementOf(now)) return
	const [entered] = await loadTournaments({
		db,
		which: eq(tournament.id, next.tournamentId),
	})
	if (!entered) return
	const fitted = await placeInTournament({
		db,
		tournamentId: next.tournamentId,
		...lineupOf(restored.rows.matchPlayer),
		exceptMatchId: next.id,
	})
	if (placementOf({ ...next, ...fitted }) !== target) {
		throw new Refusal(409, DOES_NOT_FIT)
	}
}
