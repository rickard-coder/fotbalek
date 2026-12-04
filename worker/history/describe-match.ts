import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"

type DescribeMatchParams = {
	db: Db
	blue: string[]
	orange: string[]
	scoreBlue: number
	scoreOrange: number
}

export const describeMatch = async ({
	db,
	blue,
	orange,
	scoreBlue,
	scoreOrange,
}: DescribeMatchParams) => {
	const players = await db
		.select({ id: player.id, name: player.name })
		.from(player)
		.where(inArray(player.id, [...blue, ...orange]))
	const firstNames = new Map(
		players.map(({ id, name }) => [id, name.split(" ")[0]]),
	)
	const team = (ids: string[]) =>
		ids.map((id) => firstNames.get(id)).join(" & ")
	return `${team(blue)} ${scoreBlue}:${scoreOrange} ${team(orange)}`
}
