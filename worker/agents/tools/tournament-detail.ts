import { type AgentApi, read } from "../agent-api"

type TournamentParams = { api: AgentApi; id: string }

export const tournamentDetail = async ({ api, id }: TournamentParams) => ({
	url: new URL(`/turnaje/${id}`, api.tournaments.$url()).href,
	...(await read(api.tournaments[":id"].$get({ param: { id } }))),
})

// What a change is answered with: all but the schedule and standings, which
// grow with every pair of entrants.
export const changedTournament = async (params: TournamentParams) => {
	const { url, tournament, entrants, groupProgress, bracket } =
		await tournamentDetail(params)
	return { url, tournament, entrants, groupProgress, bracket }
}
