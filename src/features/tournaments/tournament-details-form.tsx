import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { TournamentDetail } from "@/lib/api-types"
import { FormatRadios } from "./format-radios"
import type { useTournamentActions } from "./use-tournament-actions"

type TournamentDetailsFormProps = {
	detail: TournamentDetail
	update: ReturnType<typeof useTournamentActions>["update"]
	onSaved: () => void
}

// Lives only while the sheet is open, so it always starts from what is stored.
export const TournamentDetailsForm = ({
	detail: { tournament, schedule },
	update,
	onSaved,
}: TournamentDetailsFormProps) => {
	const [name, setName] = useState(tournament.name)
	const [format, setFormat] = useState(tournament.format)
	const trimmed = name.trim()
	const changed = trimmed !== tournament.name || format !== tournament.format
	const formatLocked =
		schedule.played.length > 0 ||
		schedule.upcoming.some(({ inProgress }) => inProgress)

	return (
		<form
			className="flex flex-col gap-3.5"
			onSubmit={(event) => {
				event.preventDefault()
				update.mutate(
					{
						...(trimmed !== tournament.name ? { name: trimmed } : {}),
						...(format !== tournament.format ? { format } : {}),
					},
					{
						onSuccess: () => {
							toast.success("Tournament saved.")
							onSaved()
						},
					},
				)
			}}
		>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="edit-tournament-name">Name</Label>
				<Input
					id="edit-tournament-name"
					maxLength={60}
					value={name}
					autoComplete="off"
					onChange={(event) => setName(event.target.value)}
				/>
			</div>
			<FormatRadios
				name="edit-format"
				value={format}
				disabled={formatLocked}
				onChange={setFormat}
			/>
			{formatLocked && (
				<p className="text-xs text-muted-foreground">
					The format can't change after the first match.
				</p>
			)}
			<Button
				type="submit"
				disabled={update.isPending || !changed || trimmed === ""}
			>
				Save
			</Button>
		</form>
	)
}
