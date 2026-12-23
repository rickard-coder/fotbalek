import {
	type QueryClient,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query"
import { ApiError, api, failure } from "@/lib/api"
import { isSafeRedirect } from "./is-safe-redirect"

type UseConsentParams = { search: string; userId: string }
type DecideParams = { handle: string; approve: boolean }
type RefusedParams = {
	queryClient: QueryClient
	response: Parameters<typeof failure>[0]
}

// A session that ended meanwhile brings the page back to its sign-in, and one
// that changed to the new account.
const refused = async ({ queryClient, response }: RefusedParams) => {
	const error = await failure(response)
	if (error.status === 401) queryClient.setQueryData(["me"], null)
	if (error.status === 409) {
		await queryClient.invalidateQueries({ queryKey: ["me"] })
	}
	return error
}

export const useConsent = ({ search, userId }: UseConsentParams) => {
	const queryClient = useQueryClient()

	// Each call opens a new one-time handle, so it never refetches by itself and
	// a used handle isn't kept for the next visit.
	const consent = useQuery({
		queryKey: ["agent-consent", userId, search],
		staleTime: "static",
		gcTime: 0,
		retry: false,
		queryFn: async () => {
			const response = await api.api.agents.consent.$post({ json: { search } })
			if (!response.ok) throw await refused({ queryClient, response })
			return response.json()
		},
	})

	const decision = useMutation({
		mutationFn: async (json: DecideParams) => {
			const response = await api.api.agents.consent.decision.$post({
				json: { ...json, userId },
			})
			if (!response.ok) throw await refused({ queryClient, response })
			const { redirectTo } = await response.json()
			if (!isSafeRedirect(redirectTo)) {
				throw new ApiError({
					status: 400,
					message:
						"The agent asked to go back to an unsafe address, so it wasn't opened.",
				})
			}
			return redirectTo
		},
		onSuccess: (redirectTo) => window.location.assign(redirectTo),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["agents"] }),
	})

	// The handle may be spent, so another try starts with a new one.
	const restart = async () => {
		await consent.refetch()
		decision.reset()
	}

	return { consent, decision, restart }
}
