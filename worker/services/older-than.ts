import { type AnyColumn, lt, type SQL, sql } from "drizzle-orm"

type CursorKey = { column: AnyColumn; value: number | string | undefined }

// The rows after a cursor in a list ordered newest first by the keys' columns.
// The first key starts the cursor; a tie-breaker that was not sent is left out.
export const olderThan = (keys: CursorKey[]): SQL | undefined => {
	const [first] = keys
	if (first?.value === undefined) return undefined
	const sent = keys.filter((key) => key.value !== undefined)
	if (sent.length === 1) return lt(first.column, first.value)
	const columns = sql.join(
		sent.map((key) => sql`${key.column}`),
		sql`, `,
	)
	const values = sql.join(
		sent.map((key) => sql`${key.value}`),
		sql`, `,
	)
	return sql`(${columns}) < (${values})`
}
