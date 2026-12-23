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

type DeleteMatchDialogProps = {
	open: boolean
	summary: string
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
}

export const DeleteMatchDialog = ({
	open,
	summary,
	onOpenChange,
	onConfirm,
}: DeleteMatchDialogProps) => (
	<AlertDialog open={open} onOpenChange={onOpenChange}>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>Delete this match?</AlertDialogTitle>
				<AlertDialogDescription>{summary}</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Cancel</AlertDialogCancel>
				<AlertDialogAction variant="destructive" onClick={onConfirm}>
					Delete
				</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
)
