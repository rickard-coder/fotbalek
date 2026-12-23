import { Link } from "@tanstack/react-router"
import { History, Home, TrendingUp, Trophy, Users } from "lucide-react"
import { cn } from "@/lib/utils"

const ITEMS = [
	{ to: "/", label: "Home", icon: Home },
	{ to: "/zapasy", label: "Matches", icon: History },
	{ to: "/turnaje", label: "Tournaments", icon: Trophy },
	{ to: "/hraci", label: "Players", icon: Users },
	{ to: "/elo", label: "ELO", icon: TrendingUp },
] as const

type AppNavProps = { placement: "top" | "bottom" }

export const AppNav = ({ placement }: AppNavProps) => {
	const bottom = placement === "bottom"

	return (
		<nav
			aria-label="Main menu"
			className={cn(
				bottom
					? "grid grid-cols-5 border-t bg-background px-2 pt-1.5 pb-[max(1.125rem,env(safe-area-inset-bottom))] md:hidden"
					: "hidden gap-1 md:flex",
			)}
		>
			{ITEMS.map(({ to, label, icon: Icon }) => (
				<Link
					key={to}
					to={to}
					activeOptions={{ exact: to === "/" }}
					className={cn(
						"flex items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
						bottom
							? "flex-col gap-[3px] py-1.5 text-[11px] font-medium"
							: "gap-2 rounded-md px-3 py-2 text-sm font-medium",
					)}
					activeProps={{
						className: cn(
							"!text-foreground font-semibold",
							!bottom && "bg-muted",
						),
					}}
				>
					<Icon className={bottom ? "size-5" : "size-4"} aria-hidden="true" />
					{label}
				</Link>
			))}
		</nav>
	)
}
