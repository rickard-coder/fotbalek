import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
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
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { authClient } from "@/lib/auth-client"
import { addPasskey } from "./use-redeem-invite"

type PasskeysCardProps = { playerName: string; isAdmin: boolean }

export const PasskeysCard = ({ playerName, isAdmin }: PasskeysCardProps) => {
	const queryClient = useQueryClient()
	const [removing, setRemoving] = useState<string | null>(null)

	const passkeys = useQuery({
		queryKey: ["passkeys"],
		queryFn: async () => {
			const result = await authClient.passkey.listUserPasskeys()
			if (result.error) throw new Error("Passkeys se nepodařilo načíst.")
			return result.data
		},
	})

	const add = useMutation({
		mutationFn: () => addPasskey({ name: playerName }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["passkeys"] }),
		onError: (error) => toast.error(error.message),
	})

	const remove = useMutation({
		mutationFn: async (id: string) => {
			const result = await authClient.passkey.deletePasskey({ id })
			if (result.error) throw new Error("Passkey se nepodařilo smazat.")
		},
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["passkeys"] }),
		onError: (error) => toast.error(error.message),
	})

	const list = passkeys.data ?? []
	const isLast = list.length === 1

	const requestRemoval = (id: string) =>
		isLast ? setRemoving(id) : remove.mutate(id)

	return (
		<Card>
			<CardHeader>
				<CardTitle>Moje passkeys</CardTitle>
				<CardDescription>
					Passkey je to, čím se přihlašuješ. Mít jich víc je jistější.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				{passkeys.isError && (
					<p role="alert" className="text-sm text-destructive">
						{passkeys.error.message}
					</p>
				)}
				<ul>
					{list.map((passkey) => (
						<li
							key={passkey.id}
							className="flex min-h-11 items-center justify-between gap-2 border-b border-muted"
						>
							<span className="min-w-0 truncate text-sm">
								{passkey.name || "Passkey"}
								{passkey.createdAt && (
									<span className="ml-2 text-xs text-muted-foreground">
										{new Date(passkey.createdAt).toLocaleDateString("cs-CZ", {
											timeZone: "Europe/Prague",
										})}
									</span>
								)}
							</span>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Smazat passkey ${passkey.name || ""}`.trim()}
								onClick={() => requestRemoval(passkey.id)}
							>
								<Trash2 />
							</Button>
						</li>
					))}
				</ul>
				<Button
					variant="outline"
					disabled={add.isPending}
					onClick={() => add.mutate()}
				>
					Přidat passkey
				</Button>
			</CardContent>
			<AlertDialog
				open={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Smazat poslední passkey?</AlertDialogTitle>
						<AlertDialogDescription>
							{isAdmin
								? "Bez passkey se příště nepřihlásíš a jako správci ti účet nemá kdo obnovit. Nejdřív si přidej jiný."
								: "Bez passkey se příště nepřihlásíš. Správce ti musí poslat odkaz k obnově účtu."}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Zrušit</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => removing && remove.mutate(removing)}
						>
							Smazat
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	)
}
