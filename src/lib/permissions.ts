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
// mine: the signed-in user created it; the app is never told who else did.
type MatchLike = { mine: boolean; blue: Seats; orange: Seats }
type CreatorParams = { viewer: Viewer; mine: boolean }

const playerIdsOf = (match: MatchLike) =>
	[...match.blue, ...match.orange].map((seat) => seat.id)

const createdBy = ({ viewer, mine }: CreatorParams) => (mine ? viewer.id : null)

type MayChangeMatchParams = {
	viewer: MaybeViewer
	match: MatchLike & { playedAt: number; createdAt: number }
}

type MatchVerdictParams = {
	viewer: Viewer
	match: MayChangeMatchParams["match"]
}

export const matchVerdict = ({ viewer, match }: MatchVerdictParams) =>
	canChangeMatch({
		viewer,
		match: {
			createdBy: createdBy({ viewer, mine: match.mine }),
			playedAt: match.playedAt,
			createdAt: match.createdAt,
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
		match: {
			createdBy: createdBy({ viewer, mine: match.mine }),
			playerIds: playerIdsOf(match),
		},
	}).ok

type MayEditPlayerParams = {
	viewer: MaybeViewer
	player: { id: string; hasAccount: boolean }
}

export const mayEditPlayer = ({ viewer, player }: MayEditPlayerParams) =>
	viewer != null && canEditPlayer({ viewer, player }).ok

type MayRunTournamentParams = {
	viewer: MaybeViewer
	tournament: { mine: boolean }
}

export const mayRunTournament = ({
	viewer,
	tournament,
}: MayRunTournamentParams) =>
	viewer != null &&
	canRunTournament({
		viewer,
		tournament: { createdBy: createdBy({ viewer, mine: tournament.mine }) },
	}).ok
