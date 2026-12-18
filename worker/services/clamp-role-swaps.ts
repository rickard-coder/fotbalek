import { type SQLWrapper, sql } from "drizzle-orm"
import { match } from "../db/schema"

type ClampRoleSwapsParams = { scoreBlue: SQLWrapper; scoreOrange: SQLWrapper }

// Pulls every swap point down to the new score, which keeps them in order and
// puts a swap that followed a removed goal right after the goals that remain.
// Two swaps of one side that land on the same score cancel out, as swapping
// twice at one score is no swap. The score expressions must give the new
// score: SET sees the old row.
export const clampRoleSwaps = ({
	scoreBlue,
	scoreOrange,
}: ClampRoleSwapsParams) => {
	const clamped = sql`select key, json_set(value, '$.scoreBlue', min(json_extract(value, '$.scoreBlue'), ${scoreBlue}), '$.scoreOrange', min(json_extract(value, '$.scoreOrange'), ${scoreOrange})) as swap from json_each(${match.roleSwaps})`
	const counted = sql`select key, swap, count(*) over same as copies, max(key) over same as last from (${clamped}) window same as (partition by json_extract(swap, '$.side'), json_extract(swap, '$.scoreBlue'), json_extract(swap, '$.scoreOrange'))`
	return sql`(select json_group_array(json(swap) order by key) from (${counted}) where copies % 2 = 1 and key = last)`
}
