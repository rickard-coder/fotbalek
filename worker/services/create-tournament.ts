import { z } from "zod"
import type { Db } from "../db/get-db"
import { entrant, tournament } from "../db/schema"
import { type Actor, changeInsert } from "../history/record-change"
import type { TournamentSnapshot } from "../history/tournament-snapshot"
import { Refusal } from "../refusal"
import { checkEntrantPlayers, TOO_FEW_ENTRANTS } from "./check-entrant-players"
import { checkTournamentName } from "./check-tournament-name"
import { MAX_ENTRANTS, nameInput, teamInput } from "./input-bounds"

export const createTournamentInput = z.object({
	name: nameInput.trim().min(1),
	format: z.enum(tournament.format.enumValues),
	mode: z.enum(tournament.mode.enumValues),
	entrants: z.array(z.object({ players: teamInput })).max(MAX_ENTRANTS),
})

export type CreateTournamentInput = z.infer<typeof createTournamentInput>
type CreateTournamentParams = CreateTournamentInput & { db: Db; actor: Actor }

export const createTournament = async (params: CreateTournamentParams) => {
	const { db, actor, format, mode, entrants } = params
	const name = checkTournamentName(params.name)
	if (entrants.length < 2) throw new Refusal(400, TOO_FEW_ENTRANTS)
	await checkEntrantPlayers({
		db,
		mode,
		entrants: entrants.map(({ players }) => players),
	})
	const id = crypto.randomUUID()
	const after = {
		entity: "tournament",
		version: 1,
		rows: {
			tournament: [
				{
					id,
					name,
					format,
					mode,
					bracketOrder: null,
					createdBy: actor.id,
					createdAt: Date.now(),
					deletedAt: null,
				},
			],
			entrant: entrants.map(({ players: [playerAId, playerBId] }, index) => ({
				id: crypto.randomUUID(),
				tournamentId: id,
				playerAId: playerAId!,
				playerBId: playerBId ?? null,
				seed: index + 1,
				removedAt: null,
				withdrawnAt: null,
			})),
		},
	} satisfies TournamentSnapshot
	await db.batch([
		db
			.insert(tournament)
			.values({ ...after.rows.tournament[0], version: after.version }),
		...after.rows.entrant.map((row) => db.insert(entrant).values(row)),
		changeInsert({
			db,
			actor,
			entity: "tournament",
			entityId: id,
			action: "create",
			summary: `Created tournament ${name}`,
			before: null,
			after,
		}),
	])
	return { id }
}
