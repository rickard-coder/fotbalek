import { useQueryClient } from "@tanstack/react-query"
import { LogIn } from "lucide-react"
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

const NO_PASSKEY = "Nemáš účet nebo passkey? Potřebuješ pozvánku od kolegy."

type SignInMenuProps = {
	variant?: "default" | "outline"
	align?: "center" | "end"
}

// "Přihlásit" with the passkey sign-in and a hint for who has no account yet.
export const SignInMenu = ({
	variant = "outline",
	align = "end",
}: SignInMenuProps) => {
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
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant={variant}>
					<LogIn />
					Přihlásit
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} className="w-64">
				<DropdownMenuItem onSelect={signIn} aria-describedby={hintId}>
					<LogIn />
					Přihlásit passkeyem
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<p id={hintId} className="px-2 py-1.5 text-xs text-muted-foreground">
					Nemáš účet? Otevři pozvánku, kterou ti poslal kolega.
				</p>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
