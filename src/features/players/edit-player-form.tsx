import { useMutation, useQueryClient } from "@tanstack/react-query"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select"
import { api, failure } from "@/lib/api"
import type { PlayerListItem } from "@/lib/api-types"
import { mayEditPlayer } from "@/lib/permissions"
import { useMe } from "@/lib/use-me"
import { useUndoChange } from "@/lib/use-undo-change"

// The rename went through, the merge after it did not.
class PartlySaved extends Error {}

type EditPlayerFormProps = {
	player: PlayerListItem
	players: PlayerListItem[]
	onDone: () => void
}

export const EditPlayerForm = ({
	player,
	players,
	onDone,
}: EditPlayerFormProps) => {
	const queryClient = useQueryClient()
	const undo = useUndoChange()
	const [name, setName] = useState(player.name)
	// The name and version on the server, so a retry after a failed merge
	// doesn't send the rename again.
	const [saved, setSaved] = useState({
		name: player.name,
		version: player.version,
	})
	const me = useMe()
	const [intoId, setIntoId] = useState("")
	const [confirmingDelete, setConfirmingDelete] = useState(false)
	const target = players.find((other) => other.id === intoId)
	const trimmed = name.trim()
	const renamed = trimmed !== "" && trimmed !== saved.name

	// The rename goes first: a merge hides the player, so nothing can be
	// renamed after it.
	const save = useMutation({
		mutationFn: async () => {
			if (renamed) {
				const response = await api.api.players[":id"].$patch({
					param: { id: player.id },
					json: { name: trimmed, version: saved.version },
				})
				if (!response.ok) throw await failure(response)
				const result = await response.json()
				setSaved({ name: result.name, version: result.version })
				setName(result.name)
			}
			if (intoId) {
				const response = await api.api.players[":id"].merge.$post({
					param: { id: player.id },
					json: { intoId },
				})
				if (!response.ok) {
					const error = await failure(response)
					if (!renamed) throw error
					throw new PartlySaved(
						`Name saved, but the merge failed: ${error.message}`,
					)
				}
				return (await response.json()).changeId
			}
			return null
		},
		onSuccess: async (mergeId) => {
			await queryClient.invalidateQueries()
			onDone()
			if (mergeId === null) {
				toast.success("Player saved.")
				return
			}
			toast(`Merged into ${target?.name}.`, {
				action: { label: "Undo", onClick: () => undo.mutate(mergeId) },
			})
		},
		onError: async (error) => {
			await queryClient.invalidateQueries(
				error instanceof PartlySaved ? undefined : { queryKey: ["players"] },
			)
			toast.error(error.message)
		},
	})

	const remove = useMutation({
		mutationFn: async () => {
			const response = await api.api.players[":id"].$delete({
				param: { id: player.id },
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async ({ changeId }) => {
			await queryClient.invalidateQueries()
			onDone()
			toast("Player deleted.", {
				action: { label: "Undo", onClick: () => undo.mutate(changeId) },
			})
		},
		onError: (error) => toast.error(error.message),
	})

	return (
		<form
			className="flex flex-col gap-3.5"
			onSubmit={(event) => {
				event.preventDefault()
				save.mutate()
			}}
		>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="player-name">Name</Label>
				<Input
					id="player-name"
					maxLength={40}
					className="h-11"
					value={name}
					autoComplete="off"
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			{!player.hasAccount && (
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="player-merge">Merge into another player</Label>
					<Select value={intoId} onValueChange={setIntoId}>
						<SelectTrigger id="player-merge" className="h-11 w-full">
							<SelectValue placeholder="Pick a player" />
						</SelectTrigger>
						<SelectContent>
							{players
								.filter(
									(other) =>
										other.id !== player.id &&
										mayEditPlayer({ viewer: me.data, player: other }),
								)
								.map((other) => (
									<SelectItem key={other.id} value={other.id}>
										{other.name}
									</SelectItem>
								))}
						</SelectContent>
					</Select>
					{target && (
						<p className="text-xs font-medium wrap-anywhere">
							{trimmed || player.name} disappears and their matches move to{" "}
							{target.name}.
						</p>
					)}
				</div>
			)}
			<Button
				type="submit"
				size="lg"
				className="h-12 text-[15px] font-semibold"
				disabled={save.isPending || (!renamed && !intoId)}
			>
				Save
			</Button>
			{!player.hasAccount && (
				<Button
					type="button"
					variant="outline"
					className="h-11 border-destructive/30 text-destructive hover:text-destructive"
					onClick={() => setConfirmingDelete(true)}
				>
					Delete player
				</Button>
			)}
			<AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle className="wrap-anywhere">
							Delete {player.name}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							Matches they played stay.
						</AlertDialogDescription>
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
		</form>
	)
}
