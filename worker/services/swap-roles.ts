import {
	and,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	lt,
	or,
	sql,
} from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import { GOAL } from "../domain/game-rules"
import { NO_ROLES } from "../domain/role-swaps"
import { bumpVersion } from "../history/bump-version"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { getLiveRow, MATCH_OVER } from "./check-live-status"
import { getLiveMatch } from "./list-live-matches"
import type { Acting } from "./permit"
import type { ScoreGoalInput } from "./score-goal"

type SwapRolesParams = ScoreGoalInput & { db: Db; actor: Acting; id: string }
type SwapParams = SwapRolesParams & { version: number }

const UNFINISHED: ("live" | "paused")[] = ["live", "paused"]

// Before the first goal a swap fixes the starting positions instead. The seats
// trade positions too, so position 0 stays Obrana; the primary key is checked
// row by row, hence the detour through positions 2 and 3.
const correctStart = ({ db, id, side, version }: SwapParams) => {
	const seatsOfSide = and(
		eq(matchPlayer.matchId, id),
		eq(matchPlayer.side, side),
	)
	return db
		.batch([
			db
				.update(match)
				.set({
					updatedAt: Date.now(),
					version: bumpVersion({ column: match.version, from: version }),
				})
				.where(eq(match.id, id)),
			db
				.update(matchPlayer)
				.set({
					position: sql`${matchPlayer.position} + 2`,
					role: sql`case ${matchPlayer.role} when 'defense' then 'attack' else 'defense' end`,
				})
				.where(seatsOfSide),
			db
				.update(matchPlayer)
				.set({ position: sql`3 - ${matchPlayer.position}` })
				.where(seatsOfSide),
		])
		.catch((error) => {
			throw refuseConflict({ error })
		})
}

// The same side swapping again at the same score takes its swap back.
const toggleSwap = ({ side }: Pick<SwapRolesParams, "side">) => {
	const sameSwap = sql`json_extract(value, '$.side') = ${side} and json_extract(value, '$.scoreBlue') = ${match.scoreBlue} and json_extract(value, '$.scoreOrange') = ${match.scoreOrange}`
	const earlier = sql`(select max(key) from json_each(${match.roleSwaps}) where ${sameSwap})`
	return sql`case when ${earlier} is null
		then json_insert(${match.roleSwaps}, '$[#]', json_object('side', ${side}, 'scoreBlue', ${match.scoreBlue}, 'scoreOrange', ${match.scoreOrange}))
		else (select json_group_array(json(value) order by key) from json_each(${match.roleSwaps}) where key <> ${earlier})
	end`
}

const swapAtScore = async ({ db, id, side }: SwapRolesParams) => {
	const [swapped] = await db
		.update(match)
		.set({
			roleSwaps: toggleSwap({ side }),
			updatedAt: Date.now(),
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				inArray(match.status, UNFINISHED),
				isNull(match.deletedAt),
				or(gt(match.scoreBlue, 0), gt(match.scoreOrange, 0)),
				// A side with its 10 has won, even before the match is marked finished.
				lt(match.scoreBlue, GOAL),
				lt(match.scoreOrange, GOAL),
			),
		)
		.returning({ id: match.id })
	if (!swapped) {
		const row = await getLiveRow({ db, id, allowed: UNFINISHED })
		const won = row.scoreBlue >= GOAL || row.scoreOrange >= GOAL
		throw new Refusal(409, won ? MATCH_OVER : STALE_VERSION)
	}
}

export const swapRoles = async (params: SwapRolesParams) => {
	const { db, actor, id, side } = params
	const row = await getLiveRow({ db, id, allowed: UNFINISHED })
	const roled = await db
		.select({ role: matchPlayer.role })
		.from(matchPlayer)
		.where(
			and(
				eq(matchPlayer.matchId, id),
				eq(matchPlayer.side, side),
				isNotNull(matchPlayer.role),
			),
		)
		.limit(1)
	if (roled.length === 0) throw new Refusal(409, NO_ROLES)
	if (row.scoreBlue === 0 && row.scoreOrange === 0) {
		await correctStart({ ...params, version: row.version })
	} else {
		await swapAtScore(params)
	}
	return getLiveMatch({ db, id, viewerId: actor.id })
}
