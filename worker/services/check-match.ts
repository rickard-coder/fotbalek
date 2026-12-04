import { and, inArray, isNull } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { checkFinalScore, checkLineup } from "../domain/game-rules"
import { Refusal } from "../refusal"

type CheckSeatsParams = {
	db: Db
	mode: "1v1" | "2v2"
	blue: string[]
	orange: string[]
}
type CheckMatchParams = CheckSeatsParams & {
	scoreBlue: number
	scoreOrange: number
}
export const checkSeats = async ({
	db,
	mode,
	blue,
	orange,
}: CheckSeatsParams) => {
	const lineup = checkLineup({ mode, blue, orange })
	if (!lineup.ok) throw new Refusal(400, lineup.message)
	const playerIds = [...blue, ...orange]
	const found = await db
		.select({ id: player.id })
		.from(player)
		.where(and(inArray(player.id, playerIds), isNull(player.deletedAt)))
	if (found.length !== playerIds.length) {
		throw new Refusal(404, "Hráč neexistuje.")
	}
}

export const checkMatch = async ({
	scoreBlue,
	scoreOrange,
	...seats
}: CheckMatchParams) => {
	const score = checkFinalScore({ scoreBlue, scoreOrange })
	if (!score.ok) throw new Refusal(400, score.message)
	await checkSeats(seats)
}
