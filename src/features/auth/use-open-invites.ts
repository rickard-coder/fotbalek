import { useQuery } from "@tanstack/react-query"
import { api, failure } from "@/lib/api"

export const useOpenInvites = () =>
	useQuery({
		queryKey: ["invites"],
		queryFn: async () => {
			const response = await api.api.invites.$get()
			if (!response.ok) throw await failure(response)
			return response.json()
		},
	})

type CreatedInvite = { id: string; url: string }

// The link just made, until its invite is used, canceled or closed otherwise.
export const useInviteLink = (created: CreatedInvite | undefined) => {
	const invites = useOpenInvites()
	const closed =
		invites.isSuccess && !invites.data.some(({ id }) => id === created?.id)
	return closed ? undefined : created?.url
}
