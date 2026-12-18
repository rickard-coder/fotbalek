import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Copy } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { api, failure } from "@/lib/api"
import type { AdminUser } from "@/lib/api-types"
import { copyText } from "@/lib/copy-text"
import { passkeyLabel } from "./passkey-label"

type UserCardProps = { user: AdminUser; isMe: boolean }

export const UserCard = ({ user, isMe }: UserCardProps) => {
	const queryClient = useQueryClient()
	const [confirming, setConfirming] = useState(false)
	const removed = user.accessRemovedAt !== null
	const param = { id: user.id }

	const recovery = useMutation({
		mutationFn: async () => {
			const response = await api.api.admin.users[":id"][
				"recovery-invite"
			].$post({ param })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invites"] }),
		onError: (error) => toast.error(error.message),
	})

	const removeAccess = useMutation({
		mutationFn: async () => {
			const response = await api.api.admin.users[":id"]["remove-access"].$post({
				param,
			})
			if (!response.ok) throw await failure(response)
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ["admin-users"] })
			await queryClient.invalidateQueries({ queryKey: ["invites"] })
			toast.success(`Přístup odebrán: ${user.name}.`)
		},
		onError: (error) => toast.error(error.message),
	})

	return (
		<Card>
			<CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
				<CardTitle>{user.name}</CardTitle>
				<div className="flex flex-wrap gap-1.5">
					<Badge variant="outline">
						{user.role === "admin" ? "Správce" : "Člen"}
					</Badge>
					{removed ? (
						<Badge variant="destructive">Přístup odebrán</Badge>
					) : (
						<Badge variant="secondary">{passkeyLabel(user.passkeyCount)}</Badge>
					)}
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{recovery.data && (
					<div className="flex gap-2">
						<Input
							readOnly
							aria-label="Odkaz k obnově účtu"
							value={recovery.data.url}
							onFocus={(event) => event.target.select()}
						/>
						<Button
							variant="outline"
							size="icon"
							aria-label="Zkopírovat odkaz"
							onClick={() => copyText(recovery.data.url)}
						>
							<Copy />
						</Button>
					</div>
				)}
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						disabled={recovery.isPending}
						onClick={() => recovery.mutate()}
					>
						Poslat obnovu účtu
					</Button>
					{!removed && !isMe && (
						<Button
							variant="outline"
							className="border-destructive/30 text-destructive hover:text-destructive"
							onClick={() => setConfirming(true)}
						>
							Odebrat přístup
						</Button>
					)}
				</div>
			</CardContent>
			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Odebrat přístup: {user.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							Odhlásí se a jeho passkeys se smažou. Hráč i jeho zápasy zůstanou.
							Přístup jde vrátit odkazem k obnově účtu.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Zrušit</AlertDialogCancel>
						<AlertDialogAction onClick={() => removeAccess.mutate()}>
							Odebrat
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	)
}
