import type { Db } from "../db/get-db"
import { type Actor, changeInsert } from "../history/record-change"
import { refuseConflict } from "../history/refuse-conflict"
import { type PlayerSnapshot, restoreSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"
import { getPlayer } from "./get-player"
import { IN_PLAY, playerUsage } from "./player-usage"

type DeletePlayerParams = { db: Db; actor: Actor; id: string }
type PlanPlayerRemovalParams = { db: Db; snapshot: PlayerSnapshot }

export const planPlayerRemoval = async ({
	db,
	snapshot,
}: PlanPlayerRemovalParams) => {
	const [row] = snapshot.rows.player
	const usage = await playerUsage({ db, playerId: row.id })
	if (usage.inPlay) throw new Refusal(409, IN_PLAY)
	if (usage.hasAccount) throw new Refusal(409, "Hráče s účtem nejde smazat.")
	const now = Date.now()
	return {
		action: usage.hasPlayed ? "hide" : "delete",
		summary: `Smazán hráč ${row.name}`,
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
