import { and, eq, exists, inArray, or, type SQLWrapper, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/get-db"
import { entrant, match, matchPlayer } from "../db/schema"
import { changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import { type PlayerSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { getPlayer } from "./get-player"
import { idInput } from "./input-bounds"
import { moveEntrants, repointEntrants } from "./move-entrants"
import { type Acting, permitPlayers } from "./permit"
import { IN_PLAY, playerUsage } from "./player-usage"

export const mergePlayersInput = z.object({ intoId: idInput })

export type MergePlayersInput = z.infer<typeof mergePlayersInput>
type MergePlayersParams = MergePlayersInput & {
	db: Db
	actor: Acting
	id: string
}
type CheckMergeSourceParams = { db: Db; id: string }
type MoveMatchPlayersParams = {
	db: Db
	matchIds: string[]
	from: string
	to: string
}

export const moveMatchPlayers = ({
	db,
	matchIds,
	from,
	to,
}: MoveMatchPlayersParams) => {
	const listed = (column: SQLWrapper) =>
		sql`${column} in (select value from json_each(${JSON.stringify(matchIds)}))`
	return [
		db
			.update(match)
			.set({ version: sql`${match.version} + 1`, updatedAt: Date.now() })
			.where(
				and(
					listed(match.id),
					exists(
						db
							.select({ matchId: matchPlayer.matchId })
							.from(matchPlayer)
							.where(
								and(
									eq(matchPlayer.matchId, match.id),
									eq(matchPlayer.playerId, from),
								),
							),
					),
				),
			),
		db
			.update(matchPlayer)
			.set({ playerId: to })
			.where(and(eq(matchPlayer.playerId, from), listed(matchPlayer.matchId))),
	]
}

export const checkMergeSource = async ({ db, id }: CheckMergeSourceParams) => {
	const usage = await playerUsage({ db, playerId: id })
	if (usage.inPlay) throw new Refusal(409, IN_PLAY)
	if (usage.hasAccount) {
		throw new Refusal(
			409,
			"A player with an account can't be merged into another one.",
		)
	}
}

export const mergePlayers = async (params: MergePlayersParams) => {
	const { db, actor, id, intoId } = params
	if (id === intoId) {
		throw new Refusal(400, "A player can't be merged into themselves.")
	}
	await permitPlayers({ db, actor, playerIds: [id, intoId] })
	const before = await getPlayer({ db, id })
	const into = await getPlayer({ db, id: intoId })
	await checkMergeSource({ db, id })
	const enteredBy = (playerId: string) =>
		or(eq(entrant.playerAId, playerId), eq(entrant.playerBId, playerId))
	const [moved, shared, entered, sharedTournament] = await db.batch([
		db.select().from(matchPlayer).where(eq(matchPlayer.playerId, id)),
		db
			.select({ matchId: matchPlayer.matchId })
			.from(matchPlayer)
			.where(
				and(
					eq(matchPlayer.playerId, intoId),
					inArray(
						matchPlayer.matchId,
						db
							.select({ matchId: matchPlayer.matchId })
							.from(matchPlayer)
							.where(eq(matchPlayer.playerId, id)),
					),
				),
			)
			.limit(1),
		db.select().from(entrant).where(enteredBy(id)).orderBy(entrant.id),
		db
			.select({ id: entrant.id })
			.from(entrant)
			.where(
				and(
					enteredBy(intoId),
					inArray(
						entrant.tournamentId,
						db
							.select({ tournamentId: entrant.tournamentId })
							.from(entrant)
							.where(enteredBy(id)),
					),
				),
			)
			.limit(1),
	])
	if (shared.length > 0) {
		throw new Refusal(
			409,
			"These players were in the same match, so they can't be merged.",
		)
	}
	if (sharedTournament.length > 0) {
		throw new Refusal(
			409,
			"These players were in the same tournament, so they can't be merged.",
		)
	}
	const [row] = before.rows.player
	const after = {
		entity: "player",
		version: before.version + 1,
		rows: {
			player: [{ ...row, hiddenAt: Date.now() }],
			matchPlayer: moved.map((moving) => ({ ...moving, playerId: intoId })),
			entrant: repointEntrants({ rows: entered, from: id, to: intoId }),
		},
	} satisfies PlayerSnapshot
	const [[logged]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "player",
				entityId: id,
				action: "merge",
				summary: `Merged player ${row.name} into ${into.rows.player[0].name}`,
				before: {
					...before,
					rows: { ...before.rows, matchPlayer: moved, entrant: entered },
				},
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: before.version }),
			...moveMatchPlayers({
				db,
				matchIds: moved.map((moving) => moving.matchId),
				from: id,
				to: intoId,
			}),
			...moveEntrants({ db, rows: after.rows.entrant }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { changeId: logged!.id }
}
