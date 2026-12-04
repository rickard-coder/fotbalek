import { useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LogIn, Moon, Sun } from "lucide-react"
import { useId } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { authClient } from "@/lib/auth-client"
import { initialsOf } from "@/lib/initials"
import { useTheme } from "@/lib/theme"
import { useMe } from "@/lib/use-me"
import { AppNav } from "./app-nav"

const NO_PASSKEY = "Nemáš účet nebo passkey? Potřebuješ pozvánku od kolegy."

export const AppHeader = () => {
	const { theme, toggle } = useTheme()
	const me = useMe()
	const hintId = useId()
	const queryClient = useQueryClient()

	const signIn = async () => {
		const result = await authClient.signIn.passkey().catch(() => null)
		if (!result || result.error) {
			toast.error(NO_PASSKEY)
			return
		}
		await queryClient.invalidateQueries({ queryKey: ["me"] })
	}

	return (
		<header className="flex items-center justify-between border-b py-2.5 pr-3 pl-5">
			<div className="flex items-center gap-6">
				<Link to="/" className="flex items-center gap-2.5">
					<span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
						<svg
							aria-hidden="true"
							width="18"
							height="18"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<circle cx="12" cy="12" r="9" />
							<path
								d="M12 7.5l4 2.9-1.5 4.7h-5L8 10.4z"
								fill="currentColor"
								stroke="none"
							/>
						</svg>
					</span>
					<span className="text-[17px] font-semibold tracking-tight">
						Fotbálek
					</span>
				</Link>
				<AppNav placement="top" />
			</div>
			<div className="flex items-center gap-0.5">
				<Button
					variant="ghost"
					size="icon"
					className="size-11"
					aria-label={
						theme === "dark"
							? "Přepnout na světlý režim"
							: "Přepnout na tmavý režim"
					}
					onClick={toggle}
				>
					{theme === "dark" ? <Sun /> : <Moon />}
				</Button>
				{me.data ? (
					<Link
						to="/ucet"
						aria-label="Můj účet"
						className="flex size-11 items-center justify-center"
					>
						<span className="flex size-8 items-center justify-center rounded-full bg-muted text-xs font-semibold">
							{initialsOf(me.data.name)}
						</span>
					</Link>
				) : (
					me.isSuccess && (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant="outline">
									<LogIn />
									Přihlásit
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-64">
								<DropdownMenuItem onSelect={signIn} aria-describedby={hintId}>
									<LogIn />
									Přihlásit passkeyem
								</DropdownMenuItem>
								<DropdownMenuSeparator />
								<p
									id={hintId}
									className="px-2 py-1.5 text-xs text-muted-foreground"
								>
									Nemáš účet? Otevři pozvánku, kterou ti poslal kolega.
								</p>
							</DropdownMenuContent>
						</DropdownMenu>
					)
				)}
			</div>
		</header>
	)
}
