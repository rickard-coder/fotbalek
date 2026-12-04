import { Outlet } from "@tanstack/react-router"
import { AppHeader } from "./app-header"
import { AppNav } from "./app-nav"

export const AppLayout = () => (
	<div className="flex min-h-dvh flex-col">
		<AppHeader />
		<main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3.5 px-5 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-4">
			<Outlet />
		</main>
		<div className="sticky bottom-0">
			<AppNav placement="bottom" />
		</div>
	</div>
)
