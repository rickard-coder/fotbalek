import type { InferResponseType } from "hono/client"
import type { api } from "@/lib/api"

export type LeaderboardData = InferResponseType<
	typeof api.api.leaderboard.$get,
	200
>
export type LeaderboardRow = LeaderboardData["rows"][number]
export type MonthData = InferResponseType<
	typeof api.api.leaderboard.month.$get,
	200
>
export type MonthRow = MonthData["rows"][number]
export type HomeData = InferResponseType<typeof api.api.home.$get, 200>
export type LastMatch = NonNullable<HomeData["lastMatch"]>
export type LiveList = InferResponseType<typeof api.api.live.$get, 200>
export type LiveMatch = NonNullable<LiveList["running"]>
export type PlayerProfile = InferResponseType<
	(typeof api.api.players)[":id"]["profile"]["$get"],
	200
>
export type PlayerListItem = InferResponseType<
	typeof api.api.players.$get,
	200
>[number]
export type MatchItem = InferResponseType<
	(typeof api.api.matches)[":id"]["$get"],
	200
>
export type HistoryItem = InferResponseType<
	typeof api.api.history.$get,
	200
>[number]
export type TournamentListItem = InferResponseType<
	typeof api.api.tournaments.$get,
	200
>[number]
// A picked player; in a setup form the slot index, not the seat, says the position.
export type Seat = Pick<LiveMatch["blue"][number], "id" | "name">
export type TournamentDetail = InferResponseType<
	(typeof api.api.tournaments)[":id"]["$get"],
	200
>
export type AdminUser = InferResponseType<
	typeof api.api.admin.users.$get,
	200
>[number]
export type PositionEloRow = InferResponseType<
	(typeof api.api)["elo-positions"]["$get"],
	200
>["defense"][number]
