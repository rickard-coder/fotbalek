import type { InferResponseType } from "hono/client"
import type { api } from "@/lib/api"

export type HomeData = InferResponseType<typeof api.api.home.$get, 200>
export type LeaderboardRow = HomeData["leaderboard"][number]
export type LiveMatch = NonNullable<HomeData["live"]["running"]>
export type PlayerProfile = InferResponseType<
	(typeof api.api.players)[":id"]["profile"]["$get"],
	200
>
