import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { authClient } from "@/lib/auth-client"
import { authRequest } from "@/lib/auth-request"
import { PasskeyRow } from "./passkey-row"
import { addPasskey } from "./use-redeem-invite"

type PasskeysCardProps = { playerName: string; isAdmin: boolean }

export const PasskeysCard = ({ playerName, isAdmin }: PasskeysCardProps) => {
	const queryClient = useQueryClient()

	const passkeys = useQuery({
		queryKey: ["passkeys"],
		queryFn: () =>
			authRequest({
				call: authClient.passkey.listUserPasskeys(),
				fallback: "Couldn't load your passkeys.",
			}),
	})

	const add = useMutation({
		mutationFn: () => addPasskey({ name: playerName }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["passkeys"] }),
		onError: (error) => toast.error(error.message),
	})

	const list = passkeys.data ?? []

	return (
		<Card>
			<CardHeader>
				<CardTitle>Passkeys</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{passkeys.isError && (
					<p role="alert" className="text-sm text-destructive">
						{passkeys.error.message}
					</p>
				)}
				<ul>
					{list.map((passkey) => (
						<PasskeyRow
							key={passkey.id}
							passkey={passkey}
							isLast={list.length === 1}
							isAdmin={isAdmin}
						/>
					))}
				</ul>
				<Button
					variant="outline"
					disabled={add.isPending}
					onClick={() => add.mutate()}
				>
					Add passkey
				</Button>
			</CardContent>
		</Card>
	)
}
