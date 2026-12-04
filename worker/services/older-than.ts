import { type AnyColumn, lt, sql } from "drizzle-orm"

type OlderThanParams = {
	time: AnyColumn
	id: AnyColumn
	before: number | undefined
	beforeId: string | undefined
}

export const olderThan = ({ time, id, before, beforeId }: OlderThanParams) => {
	if (before === undefined) return undefined
	if (beforeId === undefined) return lt(time, before)
	return sql`(${time}, ${id}) < (${before}, ${beforeId})`
}
