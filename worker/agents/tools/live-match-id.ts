import type { InferResponseType } from "hono/client"
import { type AgentApi, read, ToolRefusal } from "../agent-api"

type LiveList = InferResponseType<AgentApi["live"]["$get"], 200>
type LiveMatch = LiveList["paused"][number]
type MatchIdParams = { api: AgentApi; matchId: string | undefined }

const namesOf = (seats: LiveMatch["blue"]) =>
	seats.map(({ name }) => name).join(" + ")

const describePaused = (paused: LiveMatch[]) =>
	paused.length === 0
		? "No match is paused."
		: `Paused: ${paused
				.map(
					(match) =>
						`${namesOf(match.blue)} ${match.scoreBlue}:${match.scoreOrange} ${namesOf(match.orange)} (${match.id})`,
				)
				.join(", ")}.`

// The match the agent named, or else the one that is running.
export const runningMatchId = async ({ api, matchId }: MatchIdParams) => {
	if (matchId !== undefined) return matchId
	const { running, paused } = await read(api.live.$get())
	if (running) return running.id
	throw new ToolRefusal(`No match is running. ${describePaused(paused)}`)
}

// The match the agent named, or else the only paused one.
export const pausedMatchId = async ({ api, matchId }: MatchIdParams) => {
	if (matchId !== undefined) return matchId
	const { paused } = await read(api.live.$get())
	const [only, ...others] = paused
	if (only && others.length === 0) return only.id
	throw new ToolRefusal(
		only
			? `More than one match is paused, pass matchId. ${describePaused(paused)}`
			: describePaused(paused),
	)
}
