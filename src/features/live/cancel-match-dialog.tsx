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
	disabled?: boolean
	label?: string
	ariaLabel?: string
	compact?: boolean
	// Given, the dialog is opened from elsewhere (a ⋯ menu) and shows no button.
	open?: boolean
	onOpenChange?: (open: boolean) => void
	onConfirm: () => void
}

export const CancelMatchDialog = ({
	disabled = false,
	label = "Zrušit zápas",
	ariaLabel,
	compact = false,
	open,
	onOpenChange,
	onConfirm,
}: CancelMatchDialogProps) => (
	<AlertDialog open={open} onOpenChange={onOpenChange}>
		{open === undefined && (
			<AlertDialogTrigger asChild>
				<Button
					variant="ghost"
					aria-label={ariaLabel}
					size={compact ? "sm" : "default"}
					className={compact ? "text-destructive" : "h-11 text-destructive"}
					disabled={disabled}
				>
					{label}
				</Button>
			</AlertDialogTrigger>
		)}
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
