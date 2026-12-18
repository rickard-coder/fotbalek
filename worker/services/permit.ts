import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { user } from "../db/schema"
import { canEditPlayer, type Verdict, type Viewer } from "../domain/permissions"
import type { Actor } from "../history/record-change"
import type { MatchSnapshot } from "../history/snapshots"
import { Refusal } from "../refusal"

// A signed-in user acting through a route: who they are for the history, and what the rules need to know.
export type Acting = Actor & Viewer

export const permit = (verdict: Verdict) => {
	if (!verdict.ok) throw new Refusal(403, verdict.message)
}

type WithAccountParams = { db: Db; playerIds: string[] }

export const withAccount = async ({ db, playerIds }: WithAccountParams) => {
	if (playerIds.length === 0) return new Set<string>()
	const rows = await db
		.select({ playerId: user.playerId })
		.from(user)
		.where(inArray(user.playerId, playerIds))
	return new Set(rows.flatMap(({ playerId }) => (playerId ? [playerId] : [])))
}

type CheckPlayersParams = { db: Db; actor: Acting; playerIds: string[] }

export const permitPlayers = async ({
	db,
	actor,
	playerIds,
}: CheckPlayersParams) => {
	const accounts = await withAccount({ db, playerIds })
	for (const id of playerIds) {
		permit(
			canEditPlayer({
				viewer: actor,
				player: { id, hasAccount: accounts.has(id) },
			}),
		)
	}
}

export const matchFactsOf = (snapshot: MatchSnapshot) => {
	const [row] = snapshot.rows.match
	return {
		createdBy: row.createdBy,
		playedAt: row.playedAt,
		createdAt: row.createdAt,
		playerIds: snapshot.rows.matchPlayer.map((seat) => seat.playerId),
	}
}
