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
				<AlertDialogTitle>Smazat tento zápas?</AlertDialogTitle>
				<AlertDialogDescription>
					{summary}. Žebříček, ELO i tabulka turnaje se přepočítají. Do 30 dní
					ho jde obnovit.
				</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Zrušit</AlertDialogCancel>
				<AlertDialogAction onClick={onConfirm}>Smazat</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
)
