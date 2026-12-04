import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

type CancelMatchDialogProps = { disabled: boolean; onConfirm: () => void }

export const CancelMatchDialog = ({
	disabled,
	onConfirm,
}: CancelMatchDialogProps) => (
	<AlertDialog>
		<AlertDialogTrigger asChild>
			<Button
				variant="ghost"
				className="h-11 text-destructive"
				disabled={disabled}
			>
				Zrušit zápas
			</Button>
		</AlertDialogTrigger>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>Zrušit rozehraný zápas?</AlertDialogTitle>
				<AlertDialogDescription>
					Skóre se zahodí. Zrušení půjde vrátit v Historii změn.
				</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Zpět</AlertDialogCancel>
				<AlertDialogAction onClick={onConfirm}>Zrušit zápas</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
)
