import { inArray } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { player } from "../db/schema"
import { shortNames } from "../domain/short-names"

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
	const names = new Map(players.map(({ id, name }) => [id, name]))
	const seated = [...blue, ...orange]
	const short = shortNames(seated.map((id) => names.get(id) ?? ""))
	const team = (from: number, to: number) => short.slice(from, to).join(" & ")
	return `${team(0, blue.length)} ${scoreBlue}:${scoreOrange} ${team(blue.length, seated.length)}`
}
