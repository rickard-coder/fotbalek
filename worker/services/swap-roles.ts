import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match, matchPlayer } from "../db/schema"
import { NO_ROLES } from "../domain/role-swaps"
import { bumpVersion } from "../history/bump-version"
import { refuseConflict, STALE_VERSION } from "../history/refuse-conflict"
import { Refusal } from "../refusal"
import { getLiveRow } from "./check-live-status"
import { getLiveMatch } from "./list-live-matches"
import type { ScoreGoalInput } from "./score-goal"

type SwapRolesParams = ScoreGoalInput & { db: Db; id: string }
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

const appendSwap = async ({ db, id, side }: SwapRolesParams) => {
	const [swapped] = await db
		.update(match)
		.set({
			roleSwaps: sql`json_insert(${match.roleSwaps}, '$[#]', json_object('side', ${side}, 'scoreBlue', ${match.scoreBlue}, 'scoreOrange', ${match.scoreOrange}))`,
			updatedAt: Date.now(),
			version: sql`${match.version} + 1`,
		})
		.where(
			and(
				eq(match.id, id),
				inArray(match.status, UNFINISHED),
				isNull(match.deletedAt),
				or(gt(match.scoreBlue, 0), gt(match.scoreOrange, 0)),
			),
		)
		.returning({ id: match.id })
	if (!swapped) {
		await getLiveRow({ db, id, allowed: UNFINISHED })
		throw new Refusal(409, STALE_VERSION)
	}
}

export const swapRoles = async (params: SwapRolesParams) => {
	const { db, id, side } = params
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
		await appendSwap(params)
	}
	return getLiveMatch({ db, id })
}
