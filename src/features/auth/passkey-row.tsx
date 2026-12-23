import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Trash2 } from "lucide-react"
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
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import { authRequest } from "@/lib/auth-request"

type PasskeyRowProps = {
	passkey: { id: string; name?: string; createdAt: Date }
	isLast: boolean
	isAdmin: boolean
}

const when = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
})

export const PasskeyRow = ({ passkey, isLast, isAdmin }: PasskeyRowProps) => {
	const queryClient = useQueryClient()
	const [confirming, setConfirming] = useState(false)
	const name = passkey.name || "Passkey"
	const added = when.format(new Date(passkey.createdAt))

	const remove = useMutation({
		mutationFn: () =>
			authRequest({
				call: authClient.passkey.deletePasskey({ id: passkey.id }),
				fallback: "Couldn't delete the passkey.",
			}),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["passkeys"] }),
		onError: (error) => toast.error(error.message),
	})

	const consequence = () => {
		if (!isLast) return `${name}, added ${added}`
		return isAdmin
			? "Without it you can't sign in, and nobody else can let the admin back in."
			: "Without it you can't sign in until the admin gives you a recovery link."
	}

	return (
		<li className="flex min-h-11 items-center justify-between gap-2 border-b border-muted py-1.5">
			<span className="flex min-w-0 flex-col">
				<span className="truncate text-sm">{name}</span>
				<span className="truncate text-xs text-muted-foreground">
					Added {added}
				</span>
			</span>
			<Button
				variant="ghost"
				size="icon"
				aria-label={`Delete passkey: ${name}, ${added}`}
				disabled={remove.isPending}
				onClick={() => setConfirming(true)}
			>
				<Trash2 />
			</Button>
			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{isLast ? "Delete your last passkey?" : "Delete this passkey?"}
						</AlertDialogTitle>
						<AlertDialogDescription>{consequence()}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							onClick={() => remove.mutate()}
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</li>
	)
}
