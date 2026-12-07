import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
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
	})

	if (me.isPending || query.isPending) return null
	if (!me.data) {
		return (
			<p className="py-10 text-center text-sm text-muted-foreground">
				Pro úpravu zápasu se přihlas.
			</p>
		)
	}
	if (query.isError) {
		const missing =
			query.error instanceof ApiError && query.error.status === 404
		return (
			<div className="flex flex-col items-center gap-3 py-16 text-center">
				<p className="text-sm text-muted-foreground">
					{missing ? "Tenhle zápas už není." : query.error.message}
				</p>
				<Link to="/zapasy" className="text-sm underline">
					Zpět na zápasy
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
					Zpět na zápasy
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
