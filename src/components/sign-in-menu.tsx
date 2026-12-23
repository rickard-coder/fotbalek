import { useMutation, useQueryClient } from "@tanstack/react-query"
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
import { authRequest } from "@/lib/auth-request"

type SignInMenuProps = {
	variant?: "default" | "outline"
	align?: "center" | "end"
}

// "Sign in" with the passkey sign-in and a hint for who has no account yet.
export const SignInMenu = ({
	variant = "outline",
	align = "end",
}: SignInMenuProps) => {
	const hintId = useId()
	const queryClient = useQueryClient()

	const signIn = useMutation({
		mutationFn: () =>
			authRequest({
				call: authClient.signIn.passkey(),
				fallback: "Couldn't sign in. Try again.",
			}),
		// Everything: lists also say what the viewer may change.
		onSuccess: (signedIn) => signedIn && queryClient.invalidateQueries(),
		onError: (error) => toast.error(error.message),
	})

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant={variant}>
					<LogIn />
					Sign in
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align={align} className="w-64">
				<DropdownMenuItem
					onSelect={() => signIn.mutate()}
					aria-describedby={hintId}
				>
					<LogIn />
					Sign in with a passkey
				</DropdownMenuItem>
				<DropdownMenuSeparator />
				<p id={hintId} className="px-2 py-1.5 text-xs text-muted-foreground">
					No account? Ask a colleague for an invite.
				</p>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
