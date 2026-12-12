import {
	createRootRoute,
	createRoute,
	createRouter,
	Link,
} from "@tanstack/react-router"
import { AppLayout } from "@/components/app-layout"
import { UsersPage } from "@/features/admin/users-page"
import { AccountPage } from "@/features/auth/account-page"
import { InvitePage } from "@/features/auth/invite-page"
import { EloHistoryPage } from "@/features/elo/elo-history-page"
import { PositionEloPage } from "@/features/elo/position-elo-page"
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
import { CreateTournamentForm } from "@/features/tournaments/create-tournament-form"
import { TournamentPage } from "@/features/tournaments/tournament-page"
import { TournamentsPage } from "@/features/tournaments/tournaments-page"

const rootRoute = createRootRoute({
	component: AppLayout,
	notFoundComponent: () => (
		<div className="flex flex-col items-center gap-3 py-16 text-center">
			<h1 className="text-lg font-semibold">Tady nic není</h1>
			<Link to="/" className="text-sm underline">
				Zpět na přehled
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
	component: LeaderboardPage,
})

const eloHistoryRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/elo",
	component: EloHistoryPage,
})

const positionEloRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/elo/pozice",
	component: PositionEloPage,
})

const profileRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/hraci/$id",
	component: ProfilePage,
})

const matchesRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapasy",
	component: MatchesPage,
})
const editMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapasy/$id/upravit",
	component: EditMatchPage,
})
const newMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/novy",
	component: NewMatchPage,
})
const liveMatchRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/zivy/$id",
	component: LivePage,
})
const recordResultRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zapas/vysledek",
	component: RecordResultPage,
})
const tournamentsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje",
	component: TournamentsPage,
})
const newTournamentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje/novy",
	component: CreateTournamentForm,
})
const tournamentRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/turnaje/$id",
	component: TournamentPage,
})
const playersRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/hraci",
	component: PlayersPage,
})
const historyRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/historie",
	component: HistoryPage,
})
const accountRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/ucet",
	component: AccountPage,
})
const adminRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/sprava",
	component: UsersPage,
})
const inviteRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/pozvanka/$token",
	component: InvitePage,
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
	adminRoute,
	inviteRoute,
])

export const router = createRouter({ routeTree })

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router
	}
}
