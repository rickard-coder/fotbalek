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
import type { LiveMatch } from "@/lib/api-types"
import { formatScore } from "@/lib/format"
import { teamLabel } from "@/lib/team-label"

type PauseRunningDialogProps = {
	running: LiveMatch | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
}

const names = (seats: LiveMatch["blue"]) =>
	teamLabel(seats.map((seat) => seat.name))

export const PauseRunningDialog = ({
	running,
	open,
	onOpenChange,
	onConfirm,
}: PauseRunningDialogProps) => (
	<AlertDialog open={open} onOpenChange={onOpenChange}>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>Pause the running match?</AlertDialogTitle>
				{running && (
					<AlertDialogDescription className="wrap-anywhere">
						{names(running.blue)}{" "}
						{formatScore(running.scoreBlue, running.scoreOrange)}{" "}
						{names(running.orange)}
					</AlertDialogDescription>
				)}
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Cancel</AlertDialogCancel>
				<AlertDialogAction onClick={onConfirm}>
					Pause and play
				</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
)
