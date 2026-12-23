import { z } from "zod"
import type { Db } from "../db/get-db"
import { canRunTournament } from "../domain/permissions"
import type { EntrantRow } from "../history/tournament-snapshot"
import { Refusal } from "../refusal"
import { checkEntrantPlayers } from "./check-entrant-players"
import { teamInput } from "./input-bounds"
import { BRACKET_STARTED, loadTournament } from "./load-tournament"
import { type Acting, permit } from "./permit"
import { saveTournament } from "./save-tournament"

export const addEntrantInput = z.object({
	players: teamInput,
})

export type AddEntrantInput = z.infer<typeof addEntrantInput>
type AddEntrantParams = AddEntrantInput & { db: Db; actor: Acting; id: string }

export const addEntrant = async (params: AddEntrantParams) => {
	const { db, actor, id, players } = params
	const { snapshot, entrants, progress } = await loadTournament({ db, id })
	permit(
		canRunTournament({
			viewer: actor,
			tournament: snapshot.rows.tournament[0],
		}),
	)
	if (progress.bracketStarted) throw new Refusal(409, BRACKET_STARTED)
	const [row] = snapshot.rows.tournament
	const [label] = await checkEntrantPlayers({
		db,
		mode: row.mode,
		entrants: [players],
		taken: entrants
			.filter((listed) => listed.removedAt === null)
			.flatMap((listed) => listed.players.map((seated) => seated.id)),
	})
	const added = {
		id: crypto.randomUUID(),
		tournamentId: id,
		playerAId: players[0]!,
		playerBId: players[1] ?? null,
		seed: Math.max(0, ...entrants.map(({ seed }) => seed)) + 1,
		removedAt: null,
		withdrawnAt: null,
	} satisfies EntrantRow
	const { version } = await saveTournament({
		db,
		actor,
		action: "add-entrant",
		summary: `Tournament ${row.name}: added ${label}`,
		snapshot,
		changes: {
			bracketOrder:
				row.format === "knockout" && row.bracketOrder
					? [...row.bracketOrder, added.id]
					: null,
		},
		entrants: [...snapshot.rows.entrant, added],
	})
	return { id: added.id, version }
}
