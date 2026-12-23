import { useQuery } from "@tanstack/react-query"
import { LoadError } from "@/components/load-error"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { OpenInvitesCard } from "@/features/auth/open-invites-card"
import { api, failure } from "@/lib/api"
import { useMe } from "@/lib/use-me"
import { UserCard } from "./user-card"

export const UsersPage = () => {
	const me = useMe()
	const isAdmin = me.data?.role === "admin"
	const users = useQuery({
		queryKey: ["admin-users"],
		enabled: isAdmin,
		queryFn: async () => {
			const response = await api.api.admin.users.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

	if (me.isPending) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Loading…
			</p>
		)
	}
	if (!me.data) return <SignInPrompt text="Sign in to see this page." />
	if (!isAdmin) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Only the admin can do this.
			</p>
		)
	}

	return (
		<>
			<h1 className="text-lg font-semibold">Admin</h1>
			{users.isError && (
				<LoadError error={users.error} onRetry={users.refetch} />
			)}
			<div className="flex flex-col gap-2">
				{(users.data ?? []).map((user) => (
					<UserCard key={user.id} user={user} isMe={user.id === me.data?.id} />
				))}
			</div>
			<OpenInvitesCard showCreator />
		</>
	)
}
