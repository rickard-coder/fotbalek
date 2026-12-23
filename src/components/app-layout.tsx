import { Outlet, useMatches } from "@tanstack/react-router"
import { AppHeader } from "./app-header"
import { AppNav } from "./app-nav"

export const AppLayout = () => {
	const title = useMatches({
		select: (matches) => matches.at(-1)?.staticData.title,
	})

	return (
		<div className="flex min-h-dvh flex-col">
			<title>{title ? `${title} · Fotbálek` : "Fotbálek"}</title>
			<AppHeader />
			<main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3.5 px-5 py-4">
				<Outlet />
			</main>
			<div className="sticky bottom-0">
				<AppNav placement="bottom" />
			</div>
		</div>
	)
}
