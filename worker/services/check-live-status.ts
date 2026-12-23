import { eq } from "drizzle-orm"
import type { Db } from "../db/get-db"
import { match } from "../db/schema"
import { Refusal } from "../refusal"
import { MATCH_MISSING } from "./get-finished-match"

type MatchStatus = (typeof match.$inferSelect)["status"]
type StatusRow = { status: MatchStatus; deletedAt: number | null }
type CheckLiveStatusParams<Row extends StatusRow> = {
	row: Row | undefined
	allowed: MatchStatus[]
}
type GetLiveRowParams = { db: Db; id: string; allowed: MatchStatus[] }

export const MATCH_OVER = "This match is over."

const REFUSALS: Record<MatchStatus, string> = {
	live: "This match is already running.",
	paused: "This match is paused.",
	finished: MATCH_OVER,
}

export const checkLiveStatus = <Row extends StatusRow>({
	row,
	allowed,
}: CheckLiveStatusParams<Row>) => {
	if (!row || row.deletedAt !== null) throw new Refusal(404, MATCH_MISSING)
	if (!allowed.includes(row.status)) {
		throw new Refusal(409, REFUSALS[row.status])
	}
	return row
}

export const getLiveRow = async ({ db, id, allowed }: GetLiveRowParams) =>
	checkLiveStatus({
		row: await db.select().from(match).where(eq(match.id, id)).get(),
		allowed,
	})
