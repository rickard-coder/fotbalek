import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, failure } from "@/lib/api"

type AddPlayerDialogProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
}

export const AddPlayerDialog = ({
	open,
	onOpenChange,
}: AddPlayerDialogProps) => {
	const queryClient = useQueryClient()
	const [name, setName] = useState("")

	const create = useMutation({
		mutationFn: async () => {
			const response = await api.api.players.$post({ json: { name } })
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		onSuccess: async (created) => {
			await queryClient.invalidateQueries({ queryKey: ["players"] })
			toast.success(`${created.name} added.`)
			setName("")
			onOpenChange(false)
		},
		onError: (error) => toast.error(error.message),
	})

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent aria-describedby={undefined}>
				<form
					className="flex flex-col gap-4"
					onSubmit={(event) => {
						event.preventDefault()
						create.mutate()
					}}
				>
					<DialogHeader>
						<DialogTitle>Add player</DialogTitle>
					</DialogHeader>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="new-player-name">Name</Label>
						<Input
							id="new-player-name"
							maxLength={40}
							value={name}
							autoComplete="off"
							onChange={(event) => setName(event.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="submit" disabled={create.isPending || !name.trim()}>
							Add
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
