import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { CopyField } from "@/components/copy-field"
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
import { useInviteLink } from "@/features/auth/use-open-invites"
import { api, failure } from "@/lib/api"
import type { AdminUser } from "@/lib/api-types"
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
	const link = useInviteLink(recovery.data)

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
			toast.success(`Access removed: ${user.name}.`)
		},
		onError: (error) => toast.error(error.message),
	})

	return (
		<Card>
			<CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
				<CardTitle>{user.name}</CardTitle>
				<div className="flex flex-wrap gap-1.5">
					<Badge variant="outline">
						{user.role === "admin" ? "Admin" : "Member"}
					</Badge>
					{removed ? (
						<Badge variant="destructive">Access removed</Badge>
					) : (
						<Badge variant="secondary">{passkeyLabel(user.passkeyCount)}</Badge>
					)}
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{link && (
					<>
						<CopyField label="Recovery link" value={link} />
						<p className="text-xs text-muted-foreground">
							Works once, for 24 hours. Send it only to {user.name}.
						</p>
					</>
				)}
				<div className="flex flex-wrap gap-2">
					<Button
						variant="outline"
						disabled={recovery.isPending}
						onClick={() => recovery.mutate()}
					>
						{link ? "Create another link" : "Create recovery link"}
					</Button>
					{!removed && !isMe && (
						<Button
							variant="outline"
							className="border-destructive/30 text-destructive hover:text-destructive"
							onClick={() => setConfirming(true)}
						>
							Remove access
						</Button>
					)}
				</div>
			</CardContent>
			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Remove access: {user.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							Signs them out and deletes their passkeys. They can only come back
							with a recovery link.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={() => removeAccess.mutate()}
						>
							Remove
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	)
}
