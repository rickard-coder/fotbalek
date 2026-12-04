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

type CancelMatchDialogProps = {
	disabled: boolean
	label?: string
	compact?: boolean
	onConfirm: () => void
}

export const CancelMatchDialog = ({
	disabled,
	label = "Zrušit zápas",
	compact = false,
	onConfirm,
}: CancelMatchDialogProps) => (
	<AlertDialog>
		<AlertDialogTrigger asChild>
			<Button
				variant="ghost"
				size={compact ? "sm" : "default"}
				className={compact ? "text-destructive" : "h-11 text-destructive"}
				disabled={disabled}
			>
				{label}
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
