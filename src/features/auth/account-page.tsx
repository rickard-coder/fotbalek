import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { AgentsCard } from "@/features/agents/agents-card"
import { authClient } from "@/lib/auth-client"
import { authRequest } from "@/lib/auth-request"
import { useMe } from "@/lib/use-me"
import { InviteColleagueCard } from "./invite-colleague-card"
import { OpenInvitesCard } from "./open-invites-card"
import { PasskeysCard } from "./passkeys-card"

export const AccountPage = () => {
	const me = useMe()
	const navigate = useNavigate()
	const queryClient = useQueryClient()

	const signOut = useMutation({
		mutationFn: () =>
			authRequest({
				call: authClient.signOut(),
				fallback: "Couldn't sign out. Try again.",
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
			await navigate({ to: "/" })
		},
		onError: (error) => toast.error(error.message),
	})

	const signOutOthers = useMutation({
		mutationFn: () =>
			authRequest({
				call: authClient.revokeOtherSessions(),
				fallback: "Couldn't sign out the other devices. Try again.",
			}),
		onSuccess: () => toast.success("Other devices are signed out."),
		onError: (error) => toast.error(error.message),
	})

	if (!me.data) {
		if (!me.isPending) return <SignInPrompt text="Sign in to see this page." />
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Loading…
			</p>
		)
	}

	return (
		<>
			<h1 className="text-lg font-semibold">Account</h1>
			<Card>
				<CardHeader>
					<CardTitle>{me.data.name}</CardTitle>
					<CardDescription>
						{me.data.role === "admin" ? "Admin" : "Member"}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Link
						to="/hraci/$id"
						params={{ id: me.data.playerId }}
						className="text-sm font-medium underline"
					>
						My profile
					</Link>
				</CardContent>
			</Card>
			<PasskeysCard
				playerName={me.data.name}
				isAdmin={me.data.role === "admin"}
			/>
			<AgentsCard />
			<InviteColleagueCard />
			{/* The admin sees every open invite on the Admin page. */}
			{me.data.role === "member" && (
				<OpenInvitesCard showCreator={false} hideWhenEmpty />
			)}
			{me.data.role === "admin" && (
				<Button variant="outline" asChild>
					<Link to="/sprava">Manage accounts</Link>
				</Button>
			)}
			<Button
				variant="outline"
				disabled={signOutOthers.isPending}
				onClick={() => signOutOthers.mutate()}
			>
				Sign out other devices
			</Button>
			<Button
				variant="outline"
				disabled={signOut.isPending}
				onClick={() => signOut.mutate()}
			>
				Sign out
			</Button>
		</>
	)
}
