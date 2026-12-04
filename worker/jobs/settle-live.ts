import type { Db } from "../db/get-db"
import { finishStuckMatches } from "../services/finish-stuck-matches"
import { autoPause } from "./auto-pause"

type SettleLiveParams = { db: Db; now: number }

export const settleLive = async ({ db, now }: SettleLiveParams) =>
	(await finishStuckMatches({ db })) + (await autoPause({ db, now }))
