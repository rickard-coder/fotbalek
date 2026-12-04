import {
	createRootRoute,
	createRoute,
	createRouter,
	Link,
} from "@tanstack/react-router"
import { AppLayout } from "@/components/app-layout"
import { ComingSoon } from "@/components/coming-soon"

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
	component: ComingSoon,
})

const leaderboardRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/zebricek",
	component: ComingSoon,
})

const profileRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/hraci/$id",
	component: ComingSoon,
})

const comingSoon = <const Path extends string>(path: Path) =>
	createRoute({
		getParentRoute: () => rootRoute,
		path,
		component: ComingSoon,
	})

const routeTree = rootRoute.addChildren([
	homeRoute,
	leaderboardRoute,
	profileRoute,
	comingSoon("/zapasy"),
	comingSoon("/zapasy/$id/upravit"),
	comingSoon("/zapas/novy"),
	comingSoon("/zapas/zivy/$id"),
	comingSoon("/zapas/vysledek"),
	comingSoon("/turnaje"),
	comingSoon("/turnaje/$id"),
	comingSoon("/hraci"),
	comingSoon("/historie"),
	comingSoon("/ucet"),
	comingSoon("/sprava"),
	comingSoon("/pozvanka/$token"),
])

export const router = createRouter({ routeTree })

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router
	}
}
