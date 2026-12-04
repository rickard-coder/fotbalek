import { X } from "lucide-react"
import { useState } from "react"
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
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import type { TournamentDetail } from "@/lib/api-types"
import { AddEntrantForm } from "./add-entrant-form"
import { FormatRadios } from "./format-radios"
import type { useTournamentActions } from "./use-tournament-actions"

type EditTournamentSheetProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	detail: TournamentDetail
	actions: ReturnType<typeof useTournamentActions>
}

export const EditTournamentSheet = ({
	open,
	onOpenChange,
	detail,
	actions,
}: EditTournamentSheetProps) => {
	const { tournament, entrants } = detail
	const [name, setName] = useState(tournament.name)
	const [format, setFormat] = useState(tournament.format)
	const [confirmingDelete, setConfirmingDelete] = useState(false)
	const [removing, setRemoving] = useState<{
		id: string
		label: string
	} | null>(null)
	const trimmed = name.trim()
	const changed = trimmed !== tournament.name || format !== tournament.format
	const active = entrants.filter(
		({ removedAt, withdrawnAt }) => removedAt === null && withdrawnAt === null,
	)
	const takenIds = entrants
		.filter(({ removedAt }) => removedAt === null)
		.flatMap(({ players }) => players.map(({ id }) => id))

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				className="w-full gap-5 overflow-y-auto px-5 py-5 sm:max-w-md"
				onEscapeKeyDown={(event) => {
					if (
						event.target instanceof Element &&
						event.target.closest('[data-picker-open="true"]')
					) {
						event.preventDefault()
					}
				}}
			>
				<SheetTitle>Upravit turnaj</SheetTitle>
				<form
					className="flex flex-col gap-3.5"
					onSubmit={(event) => {
						event.preventDefault()
						actions.update.mutate({
							...(trimmed !== tournament.name && trimmed !== ""
								? { name: trimmed }
								: {}),
							...(format !== tournament.format ? { format } : {}),
						})
					}}
				>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="edit-tournament-name">Název</Label>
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
						onChange={setFormat}
					/>
					<p className="text-xs text-muted-foreground">
						Formát jde změnit jen před prvním zápasem.
					</p>
					<Button
						type="submit"
						disabled={actions.update.isPending || !changed || trimmed === ""}
					>
						Uložit
					</Button>
				</form>
				<div className="flex flex-col gap-2">
					<h3 className="text-[13px] font-medium">
						{tournament.mode === "2v2" ? "Dvojice" : "Hráči"} · {active.length}
					</h3>
					<ul className="flex flex-col gap-1.5">
						{active.map(({ id, label }) => (
							<li
								key={id}
								className="flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-1.5 text-sm font-medium"
							>
								<span className="truncate">{label}</span>
								<Button
									variant="ghost"
									size="icon"
									aria-label={`Odebrat z turnaje: ${label}`}
									disabled={actions.removeEntrant.isPending}
									onClick={() => setRemoving({ id, label })}
								>
									<X />
								</Button>
							</li>
						))}
					</ul>
					<AddEntrantForm
						mode={tournament.mode}
						takenIds={takenIds}
						pending={actions.addEntrant.isPending}
						onAdd={(players) => actions.addEntrant.mutate({ players })}
					/>
				</div>
				<Button
					variant="outline"
					className="border-destructive/30 text-destructive hover:text-destructive"
					onClick={() => setConfirmingDelete(true)}
				>
					Smazat turnaj
				</Button>
				<AlertDialog
					open={removing !== null}
					onOpenChange={(next) => !next && setRemoving(null)}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>
								Odebrat z turnaje: {removing?.label}?
							</AlertDialogTitle>
							<AlertDialogDescription>
								{tournament.bracketStarted
									? "Pavouk už začal, takže tento účastník zbývající zápasy prohraje skrečem."
									: "Neodehrané zápasy tohoto účastníka zmizí, odehrané zůstanou v tabulce."}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Zrušit</AlertDialogCancel>
							<AlertDialogAction
								onClick={() =>
									removing &&
									actions.removeEntrant.mutate({ entrantId: removing.id })
								}
							>
								Odebrat
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
				<AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>
								Smazat turnaj {tournament.name}?
							</AlertDialogTitle>
							<AlertDialogDescription>
								Do 30 dní ho jde obnovit.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Zrušit</AlertDialogCancel>
							<AlertDialogAction onClick={() => actions.remove.mutate()}>
								Smazat
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</SheetContent>
		</Sheet>
	)
}
