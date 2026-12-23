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
import { useMe } from "@/lib/use-me"
import { InviteColleagueCard } from "./invite-colleague-card"
import { OpenInvitesCard } from "./open-invites-card"
import { PasskeysCard } from "./passkeys-card"

export const AccountPage = () => {
	const me = useMe()
	const navigate = useNavigate()
	const queryClient = useQueryClient()

	const signOut = async () => {
		const result = await authClient.signOut()
		if (result.error) {
			toast.error("Odhlášení se nepovedlo.")
			return
		}
		await queryClient.invalidateQueries()
		await navigate({ to: "/" })
	}

	const signOutOthers = useMutation({
		mutationFn: async () => {
			const result = await authClient.revokeOtherSessions()
			if (result.error)
				throw new Error("Ostatní zařízení se odhlásit nepovedlo.")
		},
		onSuccess: () => toast.success("Ostatní zařízení jsou odhlášená."),
		onError: (error) => toast.error(error.message),
	})

	if (!me.data) {
		if (!me.isPending)
			return <SignInPrompt text="Pro tuhle stránku se přihlas." />
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Načítám…
			</p>
		)
	}

	return (
		<>
			<h1 className="text-lg font-semibold">Já</h1>
			<Card>
				<CardHeader>
					<CardTitle>{me.data.name}</CardTitle>
					<CardDescription>
						{me.data.role === "admin" ? "Správce" : "Člen"}
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Link
						to="/hraci/$id"
						params={{ id: me.data.playerId }}
						className="text-sm font-medium underline"
					>
						Můj profil
					</Link>
				</CardContent>
			</Card>
			<PasskeysCard
				playerName={me.data.name}
				isAdmin={me.data.role === "admin"}
			/>
			<AgentsCard />
			<InviteColleagueCard />
			{/* The admin sees every open invite in Správa. */}
			{me.data.role === "member" && (
				<OpenInvitesCard showCreator={false} hideWhenEmpty />
			)}
			{me.data.role === "admin" && (
				<Button variant="outline" asChild>
					<Link to="/sprava">Správa účtů</Link>
				</Button>
			)}
			<Button
				variant="outline"
				disabled={signOutOthers.isPending}
				onClick={() => signOutOthers.mutate()}
			>
				Odhlásit ostatní zařízení
			</Button>
			<Button variant="outline" onClick={signOut}>
				Odhlásit
			</Button>
		</>
	)
}
