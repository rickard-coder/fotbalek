import {
	createRootRoute,
	createRoute,
	createRouter,
	Link,
	lazyRouteComponent,
} from "@tanstack/react-router"
import { AppLayout } from "@/components/app-layout"
import { Button } from "@/components/ui/button"
import { HistoryPage } from "@/features/history/history-page"
import { HomePage } from "@/features/home/home-page"
import { LeaderboardPage } from "@/features/leaderboard/leaderboard-page"
import { LivePage } from "@/features/live/live-page"
import { NewMatchPage } from "@/features/match-setup/new-match-page"
import { EditMatchPage } from "@/features/matches/edit-match-page"
import { MatchesPage } from "@/features/matches/matches-page"
import { RecordResultPage } from "@/features/matches/record-result-page"
import { PlayersPage } from "@/features/players/players-page"
import { ProfilePage } from "@/features/players/profile-page"

declare module "@tanstack/react-router" {
	interface StaticDataRouteOption {
		// Names the browser tab, e.g. "Matches · Fotbálek".
		title?: string
	}
}

// Pages people open now and then load apart from the ones they come for.
const lazyPages = {
	account: lazyRouteComponent(
		() => import("@/features/auth/account-page"),
		"AccountPage",
	),
	admin: lazyRouteComponent(
		() => import("@/features/admin/users-page"),
		"UsersPage",
	),
	connect: lazyRouteComponent(
		() => import("@/features/agents/connect-page"),
		"ConnectPage",
	),
	invite: lazyRouteComponent(
		() => import("@/features/auth/invite-page"),
		"InvitePage",
	),
	tournaments: lazyRouteComponent(
		() => import("@/features/tournaments/tournaments-page"),
		"TournamentsPage",
	),
	newTournament: lazyRouteComponent(
		() => import("@/features/tournaments/create-tournament-form"),
		"CreateTournamentForm",
	),
	tournament: lazyRouteComponent(
		() => import("@/features/tournaments/tournament-page"),
		"TournamentPage",
	),
	eloHistory: lazyRouteComponent(
		() => import("@/features/elo/elo-history-page"),
		"EloHistoryPage",
	),
	positionElo: lazyRouteComponent(
		() => import("@/features/elo/position-elo-page"),
		"PositionEloPage",
	),
}

// Fetched once the first page is up, so that opening one needs no wait and still
// works on a dropped connection or after a deploy replaced the files.
window.addEventListener("load", () => {
	for (const page of Object.values(lazyPages)) page.preload?.()
})

const rootRoute = createRootRoute({
	component: AppLayout,
	notFoundComponent: () => (
		<div className="flex flex-col items-center gap-3 py-16 text-center">
			<h1 className="text-lg font-semibold">Nothing here</h1>
			<Link to="/" className="text-sm underline">
				Back to Home
			</Link>
		</div>
	),
})

const homeRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/",
	component: HomePage,
})

const leaderboardRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zebricek",
	staticData: { title: "Leaderboard" },
	component: LeaderboardPage,
})

const eloHistoryRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/elo",
	staticData: { title: "ELO history" },
	component: lazyPages.eloHistory,
})

const positionEloRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/elo/pozice",
	staticData: { title: "ELO by position" },
	component: lazyPages.positionElo,
})

const profileRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/hraci/$id",
	staticData: { title: "Player" },
	component: ProfilePage,
})

const matchesRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapasy",
	staticData: { title: "Matches" },
	component: MatchesPage,
})
const editMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapasy/$id/upravit",
	staticData: { title: "Edit match" },
	component: EditMatchPage,
})
const newMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/novy",
	staticData: { title: "New match" },
	component: NewMatchPage,
})
const liveMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/zivy/$id",
	staticData: { title: "Live match" },
	component: LivePage,
})
const recordResultRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/vysledek",
	staticData: { title: "Add result" },
	component: RecordResultPage,
})
const tournamentsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje",
	staticData: { title: "Tournaments" },
	component: lazyPages.tournaments,
})
const newTournamentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje/novy",
	staticData: { title: "New tournament" },
	component: lazyPages.newTournament,
})
const tournamentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje/$id",
	staticData: { title: "Tournament" },
	component: lazyPages.tournament,
})
const playersRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/hraci",
	staticData: { title: "Players" },
	component: PlayersPage,
})
const historyRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/historie",
	staticData: { title: "History" },
	component: HistoryPage,
})
const accountRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/ucet",
	staticData: { title: "Account" },
	component: lazyPages.account,
})
const connectRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/propojit",
	staticData: { title: "Connect an agent" },
	component: lazyPages.connect,
})
const adminRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/sprava",
	staticData: { title: "Admin" },
	component: lazyPages.admin,
})
const inviteRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/pozvanka/$token",
	staticData: { title: "Invite" },
	component: lazyPages.invite,
})

const routeTree = rootRoute.addChildren([
	homeRoute,
	leaderboardRoute,
	eloHistoryRoute,
	positionEloRoute,
	profileRoute,
	matchesRoute,
	editMatchRoute,
	newMatchRoute,
	liveMatchRoute,
	recordResultRoute,
	tournamentsRoute,
	newTournamentRoute,
	tournamentRoute,
	playersRoute,
	historyRoute,
	accountRoute,
	connectRoute,
	adminRoute,
	inviteRoute,
])

// No page keeps state in the query string. The one that comes with an agent to
// /propojit has to stay exactly as it came, also after a reload, so the router
// carries it whole instead of parsing and re-encoding it.
export const router = createRouter({
	routeTree,
	defaultPendingComponent: () => (
		<p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
	),
	defaultErrorComponent: () => (
		<div
			role="alert"
			className="flex flex-col items-center gap-3 px-4 py-16 text-center"
		>
			<p className="text-sm text-destructive">This page couldn't load.</p>
			<Button variant="outline" onClick={() => window.location.reload()}>
				Reload
			</Button>
		</div>
	),
	parseSearch: (raw): { raw?: string } => (raw ? { raw } : {}),
	stringifySearch: ({ raw = "" }) => raw,
})

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router
	}
}
