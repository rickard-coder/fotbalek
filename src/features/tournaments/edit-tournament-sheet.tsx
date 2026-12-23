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
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet"
import type { TournamentDetail } from "@/lib/api-types"
import { AddEntrantForm } from "./add-entrant-form"
import { TournamentDetailsForm } from "./tournament-details-form"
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
	const [confirmingDelete, setConfirmingDelete] = useState(false)
	const [removing, setRemoving] = useState<{
		id: string
		label: string
	} | null>(null)
	const active = entrants.filter(
		({ removedAt, withdrawnAt }) => removedAt === null && withdrawnAt === null,
	)
	const doubles = tournament.mode === "2v2"
	const tooFew = !tournament.bracketStarted && active.length <= 2
	const takenIds = entrants
		.filter(({ removedAt }) => removedAt === null)
		.flatMap(({ players }) => players.map(({ id }) => id))

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				className="w-full gap-0 sm:max-w-md"
				aria-describedby={undefined}
				onEscapeKeyDown={(event) => {
					if (
						event.target instanceof Element &&
						event.target.closest('[data-picker-open="true"]')
					) {
						event.preventDefault()
					}
				}}
			>
				<SheetHeader className="border-b px-5">
					<SheetTitle>Edit tournament</SheetTitle>
				</SheetHeader>
				<div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
					<TournamentDetailsForm
						detail={detail}
						update={actions.update}
						onSaved={() => onOpenChange(false)}
					/>
					<div className="flex flex-col gap-2">
						<h3 className="text-[13px] font-medium">
							{doubles ? "Pairs" : "Players"} · {active.length}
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
										aria-label={`Remove ${label}`}
										disabled={tooFew || actions.removeEntrant.isPending}
										onClick={() => setRemoving({ id, label })}
									>
										<X />
									</Button>
								</li>
							))}
						</ul>
						{tooFew && (
							<p className="text-xs text-muted-foreground">
								At least two {doubles ? "pairs" : "players"} have to stay.
							</p>
						)}
						{tournament.bracketStarted ? (
							<p className="text-xs text-muted-foreground">
								The bracket has started, so nobody can join.
							</p>
						) : (
							<AddEntrantForm
								mode={tournament.mode}
								takenIds={takenIds}
								pending={actions.addEntrant.isPending}
								onAdd={(players) => actions.addEntrant.mutate({ players })}
							/>
						)}
					</div>
					<Button
						variant="outline"
						className="border-destructive/30 text-destructive hover:text-destructive"
						onClick={() => setConfirmingDelete(true)}
					>
						Delete tournament
					</Button>
				</div>
				<AlertDialog
					open={removing !== null}
					onOpenChange={(next) => !next && setRemoving(null)}
				>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle className="wrap-anywhere">
								Remove {removing?.label}?
							</AlertDialogTitle>
							<AlertDialogDescription>
								{tournament.bracketStarted
									? "They lose their remaining matches by walkover."
									: "Their unplayed matches go away, results stay."}
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								onClick={() =>
									removing &&
									actions.removeEntrant.mutate({ entrantId: removing.id })
								}
							>
								Remove
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
				<AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle className="wrap-anywhere">
								Delete {tournament.name}?
							</AlertDialogTitle>
							<AlertDialogDescription>
								Its matches stay as ordinary matches.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								onClick={() => actions.remove.mutate()}
							>
								Delete
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</SheetContent>
		</Sheet>
	)
}
