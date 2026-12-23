import { z } from "zod"
import type { Db } from "../db/get-db"
import { canRunTournament } from "../domain/permissions"
import { sameMembers } from "../domain/same-members"
import { Refusal } from "../refusal"
import { idInput, MAX_ENTRANTS } from "./input-bounds"
import { BRACKET_STARTED, loadTournament } from "./load-tournament"
import { type Acting, permit } from "./permit"
import { saveTournament } from "./save-tournament"

export const setBracketOrderInput = z.object({
	entrantIds: z.array(idInput).max(MAX_ENTRANTS),
})

export type SetBracketOrderInput = z.infer<typeof setBracketOrderInput>
type SetBracketOrderParams = SetBracketOrderInput & {
	db: Db
	actor: Acting
	id: string
}

export const setBracketOrder = async (params: SetBracketOrderParams) => {
	const { db, actor, id, entrantIds } = params
	const { snapshot, progress } = await loadTournament({ db, id })
	permit(
		canRunTournament({
			viewer: actor,
			tournament: snapshot.rows.tournament[0],
		}),
	)
	const [row] = snapshot.rows.tournament
	if (row.format === "round_robin") {
		throw new Refusal(409, "A round robin has no bracket.")
	}
	if (progress.bracketStarted) throw new Refusal(409, BRACKET_STARTED)
	if (!progress.groupComplete) {
		throw new Refusal(409, "The bracket can be set only after the group.")
	}
	if (!sameMembers({ left: entrantIds, right: progress.seeds })) {
		throw new Refusal(400, "The bracket must keep the same players.")
	}
	if (row.bracketOrder?.join() === entrantIds.join()) {
		return { version: snapshot.version }
	}
	const { version } = await saveTournament({
		db,
		actor,
		action: "bracket-order",
		summary: `Tournament ${row.name}: changed bracket order`,
		snapshot,
		changes: { bracketOrder: entrantIds },
	})
	return { version }
}
