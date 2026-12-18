import { useQuery } from "@tanstack/react-query"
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
				Načítám…
			</p>
		)
	}
	if (!isAdmin) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Tohle může jen správce.
			</p>
		)
	}

	return (
		<>
			<h1 className="text-lg font-semibold">Správa</h1>
			{users.isError && (
				<p role="alert" className="text-sm text-destructive">
					{users.error.message}
				</p>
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
