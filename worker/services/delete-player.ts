import type { Db } from "../db/get-db"
import { changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import { type PlayerSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { getPlayer } from "./get-player"
import { type Acting, permitPlayers } from "./permit"
import { IN_PLAY, playerUsage } from "./player-usage"

type DeletePlayerParams = { db: Db; actor: Acting; id: string }
type PlanPlayerRemovalParams = { db: Db; snapshot: PlayerSnapshot }

export const planPlayerRemoval = async ({
	db,
	snapshot,
}: PlanPlayerRemovalParams) => {
	const [row] = snapshot.rows.player
	const usage = await playerUsage({ db, playerId: row.id })
	if (usage.inPlay) throw new Refusal(409, IN_PLAY)
	if (usage.hasAccount)
		throw new Refusal(409, "A player with an account can't be deleted.")
	const now = Date.now()
	return {
		action: usage.hasPlayed ? "hide" : "delete",
		summary: `Deleted player ${row.name}`,
		after: {
			entity: "player",
			version: snapshot.version + 1,
			rows: {
				player: [
					usage.hasPlayed
						? { ...row, hiddenAt: now }
						: { ...row, deletedAt: now },
				],
			},
		} satisfies PlayerSnapshot,
	}
}

export const deletePlayer = async ({ db, actor, id }: DeletePlayerParams) => {
	await permitPlayers({ db, actor, playerIds: [id] })
	const before = await getPlayer({ db, id })
	const { action, summary, after } = await planPlayerRemoval({
		db,
		snapshot: before,
	})
	const [[logged]] = await db
		.batch([
			changeInsert({
				db,
				actor,
				entity: "player",
				entityId: id,
				action,
				summary,
				before,
				after,
			}),
			...restoreSnapshot({ db, snapshot: after, from: before.version }),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
	return { changeId: logged!.id }
}
