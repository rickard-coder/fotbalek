import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ApiError, failure } from "@/lib/api"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-error-message"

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
			})
			if (!response.ok) throw await failure(response)
			return (await response.json()) as RedeemedUser
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
	})
}

type AddPasskeyParams = { name?: string }

export const addPasskey = async ({ name }: AddPasskeyParams) => {
	const result = await authClient.passkey.addPasskey({ name })
	if (result?.error) {
		throw new ApiError({
			status: 400,
			message: authErrorMessage({
				code: "code" in result.error ? result.error.code : undefined,
				fallback: "Passkey se nepřidal.",
			}),
		})
	}
}
