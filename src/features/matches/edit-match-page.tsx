import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { SignInPrompt } from "@/components/sign-in-prompt"
import { ApiError, api, failure } from "@/lib/api"
import { matchVerdict } from "@/lib/permissions"
import { useMe } from "@/lib/use-me"
import { EditMatchForm } from "./edit-match-form"

export const EditMatchPage = () => {
	const { id } = useParams({ from: "/zapasy/$id/upravit" })
	const me = useMe()
	const query = useQuery({
		queryKey: ["match", id],
		queryFn: async () => {
			const response = await api.api.matches[":id"].$get({ param: { id } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		retry: false,
		// A newer version starts the form over, so none is fetched behind the back
		// of someone who is typing; saving finds out.
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	})

	if (me.isPending || query.isPending) return null
	if (!me.data) {
		return <SignInPrompt text="Sign in to edit this match." />
	}
	if (query.isError) {
		const missing =
			query.error instanceof ApiError && query.error.status === 404
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<p className="text-sm text-muted-foreground">
					{missing ? "This match is gone." : query.error.message}
				</p>
				<Link to="/zapasy" className="text-sm underline">
					Back to matches
				</Link>
			</div>
		)
	}

	const verdict = matchVerdict({ viewer: me.data, match: query.data })
	if (!verdict.ok) {
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<p className="text-sm text-muted-foreground">{verdict.message}</p>
				<Link to="/zapasy" className="text-sm underline">
					Back to matches
				</Link>
			</div>
		)
	}

	return (
		<EditMatchForm
			key={`${query.data.id}-${query.data.version}`}
			match={query.data}
		/>
	)
}
