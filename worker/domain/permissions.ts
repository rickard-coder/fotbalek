// Who may change what. Shared by the server, which enforces it, and the app, which hides what you may not use.

export const LOCK_MS = 7 * 24 * 60 * 60 * 1000

export const PLAYER_ONLY = "Hráče s účtem může upravit jen on sám nebo správce."
export const MATCH_ONLY =
	"Zápas může upravit jen ten, kdo ho hrál nebo zapsal, nebo správce."
export const MATCH_LOCKED = "Zápasy starší než 7 dní může měnit jen správce."
export const LIVE_ONLY =
	"Zápas může zrušit jen ten, kdo ho hraje nebo začal, nebo správce."
export const TOURNAMENT_ONLY =
	"Turnaj může měnit jen ten, kdo ho založil, nebo správce."

export type Viewer = {
	id: string
	playerId: string | null
	role: "admin" | "member"
}

// Who created a record; null where only "not the viewer" is known, as in the app.
type CreatedBy = string | null

const allow = { ok: true } as const
const refuse = (message: string) => ({ ok: false, message }) as const

export type Verdict = typeof allow | ReturnType<typeof refuse>

const isAdmin = (viewer: Viewer) => viewer.role === "admin"

const playsIn = ({
	viewer,
	playerIds,
}: {
	viewer: Viewer
	playerIds: string[]
}) => viewer.playerId !== null && playerIds.includes(viewer.playerId)

type CanEditPlayerParams = {
	viewer: Viewer
	player: { id: string; hasAccount: boolean }
}

export const canEditPlayer = ({
	viewer,
	player,
}: CanEditPlayerParams): Verdict =>
	isAdmin(viewer) || !player.hasAccount || viewer.playerId === player.id
		? allow
		: refuse(PLAYER_ONLY)

type CanChangeMatchParams = {
	viewer: Viewer
	match: {
		createdBy: CreatedBy
		playedAt: number
		createdAt: number
		playerIds: string[]
	}
	now: number
}

export const canChangeMatch = ({
	viewer,
	match,
	now,
}: CanChangeMatchParams): Verdict => {
	if (isAdmin(viewer)) return allow
	if (match.createdBy !== viewer.id && !playsIn({ viewer, ...match })) {
		return refuse(MATCH_ONLY)
	}
	// A match dated back still counts from when it was logged, so its players
	// get the full 7 days to fix or delete it.
	const since = Math.max(match.playedAt, match.createdAt)
	return now - since > LOCK_MS ? refuse(MATCH_LOCKED) : allow
}

type CanCancelLiveParams = {
	viewer: Viewer
	match: { createdBy: CreatedBy; playerIds: string[] }
}

export const canCancelLive = ({
	viewer,
	match,
}: CanCancelLiveParams): Verdict =>
	isAdmin(viewer) ||
	match.createdBy === viewer.id ||
	playsIn({ viewer, ...match })
		? allow
		: refuse(LIVE_ONLY)

type CanRunTournamentParams = {
	viewer: Viewer
	tournament: { createdBy: CreatedBy }
}

export const canRunTournament = ({
	viewer,
	tournament,
}: CanRunTournamentParams): Verdict =>
	isAdmin(viewer) || tournament.createdBy === viewer.id
		? allow
		: refuse(TOURNAMENT_ONLY)
