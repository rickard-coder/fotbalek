import {
	canCancelLive,
	canChangeMatch,
	canEditPlayer,
	canRunTournament,
	type Viewer,
} from "../../worker/domain/permissions"

// The server's rules, read for the signed-in user so the app only shows what they may use.

type MaybeViewer = Viewer | null | undefined
type Seats = { id: string }[]
type MatchLike = { createdBy: string; blue: Seats; orange: Seats }

const playerIdsOf = (match: MatchLike) =>
	[...match.blue, ...match.orange].map((seat) => seat.id)

type MayChangeMatchParams = {
	viewer: MaybeViewer
	match: MatchLike & { playedAt: number }
}

type MatchVerdictParams = {
	viewer: Viewer
	match: MayChangeMatchParams["match"]
}

export const matchVerdict = ({ viewer, match }: MatchVerdictParams) =>
	canChangeMatch({
		viewer,
		match: {
			createdBy: match.createdBy,
			playedAt: match.playedAt,
			playerIds: playerIdsOf(match),
		},
		now: Date.now(),
	})

export const mayChangeMatch = ({ viewer, match }: MayChangeMatchParams) =>
	viewer != null && matchVerdict({ viewer, match }).ok

type MayCancelLiveParams = { viewer: MaybeViewer; match: MatchLike }

export const mayCancelLive = ({ viewer, match }: MayCancelLiveParams) =>
	viewer != null &&
	canCancelLive({
		viewer,
		match: { createdBy: match.createdBy, playerIds: playerIdsOf(match) },
	}).ok

type MayEditPlayerParams = {
	viewer: MaybeViewer
	player: { id: string; hasAccount: boolean }
}

export const mayEditPlayer = ({ viewer, player }: MayEditPlayerParams) =>
	viewer != null && canEditPlayer({ viewer, player }).ok

type MayRunTournamentParams = {
	viewer: MaybeViewer
	tournament: { createdBy: string }
}

export const mayRunTournament = ({
	viewer,
	tournament,
}: MayRunTournamentParams) =>
	viewer != null && canRunTournament({ viewer, tournament }).ok
