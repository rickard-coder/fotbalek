import { and, inArray, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import {
	checkFinalScore,
	checkLineup,
	type MatchMode,
} from "../domain/game-rules"
import { checkRoleSwaps } from "../domain/role-swaps"
import { Refusal } from "../refusal"

type CheckSeatsParams = {
	db: Db
	mode: MatchMode
	blue: string[]
	orange: string[]
	keepHidden?: string[]
}
type CheckMatchParams = CheckSeatsParams & Parameters<typeof checkFinalScore>[0]
type CheckSwapsParams = Parameters<typeof checkRoleSwaps>[0]

export const checkSeats = async ({
	db,
	mode,
	blue,
	orange,
	keepHidden = [],
}: CheckSeatsParams) => {
	const lineup = checkLineup({ mode, blue, orange })
	if (!lineup.ok) throw new Refusal(400, lineup.message)
	const playerIds = [...blue, ...orange]
	const found = await db
		.select({ id: player.id, hiddenAt: player.hiddenAt })
		.from(player)
		.where(and(inArray(player.id, playerIds), isNull(player.deletedAt)))
	if (found.length !== playerIds.length) {
		throw new Refusal(404, "This player doesn't exist.")
	}
	if (
		found.some(
			({ id, hiddenAt }) => hiddenAt !== null && !keepHidden.includes(id),
		)
	) {
		throw new Refusal(409, "This player is hidden.")
	}
}

export const checkMatch = async ({
	scoreBlue,
	scoreOrange,
	stored,
	...seats
}: CheckMatchParams) => {
	const score = checkFinalScore({ scoreBlue, scoreOrange, stored })
	if (!score.ok) throw new Refusal(400, score.message)
	await checkSeats(seats)
}

export const checkSwaps = (params: CheckSwapsParams) => {
	const swaps = checkRoleSwaps(params)
	if (!swaps.ok) throw new Refusal(400, swaps.message)
}
