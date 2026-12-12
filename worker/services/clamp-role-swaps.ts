import { type SQLWrapper, sql } from "drizzle-orm"
import { match } from "../db/schema"

type ClampRoleSwapsParams = { scoreBlue: SQLWrapper; scoreOrange: SQLWrapper }

// Pulls every swap point down to the new score, which keeps them in order and
// puts a swap that followed a removed goal right after the goals that remain.
// The score expressions must give the new score: SET sees the old row.
export const clampRoleSwaps = ({
	scoreBlue,
	scoreOrange,
}: ClampRoleSwapsParams) =>
	sql`(select json_group_array(json_set(value, '$.scoreBlue', min(json_extract(value, '$.scoreBlue'), ${scoreBlue}), '$.scoreOrange', min(json_extract(value, '$.scoreOrange'), ${scoreOrange})) order by key) from json_each(${match.roleSwaps}))`
