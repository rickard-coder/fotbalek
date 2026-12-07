import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import type { MatchSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { loadTournaments } from "./load-tournament"
import { DOES_NOT_FIT, placeInTournament } from "./place-in-tournament"
import { planTournamentEdit } from "./plan-tournament-edit"
import { lineupOf } from "./seats-of"

type MatchRow = MatchSnapshot["rows"]["match"][0]
type PlanMatchRestoreParams = {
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

const checkPlacement = async ({
	db,
	current,
	restored,
}: PlanMatchRestoreParams) => {
	const [now] = current.rows.match
	const [next] = restored.rows.match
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
		mode: next.mode,
		tournamentId: next.tournamentId,
		...lineupOf(restored.rows.matchPlayer),
		exceptMatchId: next.id,
	})
	if (placementOf({ ...next, ...fitted }) !== target) {
		throw new Refusal(409, DOES_NOT_FIT)
	}
}

export const planMatchRestore = async (params: PlanMatchRestoreParams) => {
	const [now] = params.current.rows.match
	const [next] = params.restored.rows.match
	const live = (row: MatchRow) => (row.deletedAt === null ? row : null)
	const plan = await planTournamentEdit({
		db: params.db,
		before: live(now),
		after: live(next),
	})
	await checkPlacement(params)
	return plan
}
