import type { Db } from "../db/get-db"
import { change } from "../db/schema"

export type Actor = { id: string; name: string }

type RecordChangeParams = {
	db: Db
	actor: Actor
	entity: (typeof change.$inferInsert)["entity"]
	entityId: string
	action: string
	summary: string
	before: unknown
	after: unknown
}

export const changeInsert = ({ db, actor, ...rest }: RecordChangeParams) =>
	db
		.insert(change)
		.values({ actorUserId: actor.id, actorName: actor.name, ...rest })
		.returning()

export const recordChange = async (params: RecordChangeParams) => {
	const [row] = await changeInsert(params)
	return row!
}
