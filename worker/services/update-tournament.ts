import { z } from "zod"
import type { Db } from "../db/get-db"
import { tournament } from "../db/schema"
import { canRunTournament } from "../domain/permissions"
import { STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { checkTournamentName } from "./check-tournament-name"
import { nameInput } from "./input-bounds"
import { loadTournament } from "./load-tournament"
import { type Acting, permit } from "./permit"
import { saveTournament } from "./save-tournament"

export const updateTournamentInput = z.object({
	name: nameInput.trim().min(1).optional(),
	format: z.enum(tournament.format.enumValues).optional(),
	version: z.number().int(),
})

export type UpdateTournamentInput = z.infer<typeof updateTournamentInput>
type UpdateTournamentParams = UpdateTournamentInput & {
	db: Db
	actor: Acting
	id: string
}

export const FORMAT_LOCKED =
	"The format can change only before the first match."

const FORMAT_LABELS = {
	round_robin: "round robin",
	knockout: "knockout",
	group_knockout: "group + knockout",
}

export const updateTournament = async (params: UpdateTournamentParams) => {
	const { db, actor, id, version } = params
	const { snapshot, matches } = await loadTournament({ db, id })
	permit(
		canRunTournament({
			viewer: actor,
			tournament: snapshot.rows.tournament[0],
		}),
	)
	if (snapshot.version !== version) throw new Refusal(409, STALE_VERSION)
	const [row] = snapshot.rows.tournament
	const name =
		params.name === undefined ? row.name : checkTournamentName(params.name)
	const format = params.format ?? row.format
	const renamed = name !== row.name
	const reformatted = format !== row.format
	if (!renamed && !reformatted) return { id, version }
	if (reformatted && matches.length > 0) {
		throw new Refusal(409, FORMAT_LOCKED)
	}
	const renaming = `Renamed tournament ${row.name} to ${name}`
	const reformatting = `format changed to ${FORMAT_LABELS[format]}`
	const saved = await saveTournament({
		db,
		actor,
		action: "update",
		summary: !reformatted
			? renaming
			: renamed
				? `${renaming}, ${reformatting}`
				: `Tournament ${row.name}: ${reformatting}`,
		snapshot,
		changes: reformatted ? { name, format, bracketOrder: null } : { name },
	})
	return { id, version: saved.version }
}
