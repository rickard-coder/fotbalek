import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ApiError, failure, NO_CONNECTION } from "@/lib/api"
import { authClient } from "@/lib/auth-client"
import { authRequest } from "@/lib/auth-request"

type RedeemInviteParams = {
	token: string
	playerId?: string
	newPlayerName?: string
}

type RedeemedUser = { user: { name: string } }

export const useRedeemInvite = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (params: RedeemInviteParams) => {
			const response = await fetch("/api/auth/invite/redeem", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(params),
			}).catch(() => {
				throw new ApiError({ status: 0, message: NO_CONNECTION })
			})
			if (!response.ok) throw await failure(response)
			return (await response.json()) as RedeemedUser
		},
		// Not awaited: the page moves on to the passkey before the header catches up.
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["me"] })
		},
	})
}

type AddPasskeyParams = { name: string }

// The name is what the phone shows at sign-in. Answers null when the person
// closed the prompt.
export const addPasskey = ({ name }: AddPasskeyParams) =>
	authRequest({
		call: authClient.passkey.addPasskey({ name }),
		fallback: "Couldn't add the passkey. Try again.",
	})
