import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { type RoleSwap, type Side, swapCount } from "../domain/positions"
import { shortNames } from "../domain/short-names"

type DescribeMatchParams = {
	db: Db
	// A pair comes as it started, [Defense, Attack].
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
	roleSwaps: RoleSwap[]
}

export const describeMatch = async ({
	db,
	blue,
	orange,
	scoreBlue,
	scoreOrange,
	roleSwaps,
}: DescribeMatchParams) => {
	const players = await db
		.select({ id: player.id, name: player.name })
		.from(player)
		.where(inArray(player.id, [...blue, ...orange]))
	const names = new Map(players.map(({ id, name }) => [id, name]))
	// A pair in the positions it finished in, Defense first, like the live screen.
	const finished = (side: Side, ids: string[]) =>
		swapCount({ swaps: roleSwaps, side }) % 2 === 1 ? ids.toReversed() : ids
	const seated = [...finished("blue", blue), ...finished("orange", orange)]
	const short = shortNames(seated.map((id) => names.get(id) ?? ""))
	const team = (from: number, to: number) => short.slice(from, to).join(" & ")
	return `${team(0, blue.length)} ${scoreBlue}:${scoreOrange} ${team(blue.length, seated.length)}`
}
