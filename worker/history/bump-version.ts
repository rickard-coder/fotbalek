import { type AnyColumn, sql } from "drizzle-orm"

type BumpVersionParams = { column: AnyColumn; from: number; to?: number }

// A stale row gets NULL, which fails the NOT NULL column and rolls back the
// whole batch; a `WHERE version = ?` would let the rest of the batch commit.
export const bumpVersion = ({
	column,
	from,
	to = from + 1,
}: BumpVersionParams) =>
	sql<number>`case when ${column} = ${from} then ${to} end`
