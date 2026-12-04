import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import type { PlayerListItem } from "@/lib/api-types"
import { EditPlayerForm } from "./edit-player-form"

type EditPlayerSheetProps = {
	player: PlayerListItem | null
	players: PlayerListItem[]
	onClose: () => void
}

export const EditPlayerSheet = ({
	player,
	players,
	onClose,
}: EditPlayerSheetProps) => (
	<Sheet open={player !== null} onOpenChange={(open) => !open && onClose()}>
		<SheetContent
			side="bottom"
			className="gap-3.5 rounded-t-2xl px-5 pt-3 pb-7 md:mx-auto md:max-w-md"
		>
			<SheetTitle>Upravit hráče</SheetTitle>
			{player && (
				<EditPlayerForm
					key={player.id}
					player={player}
					players={players}
					onDone={onClose}
				/>
			)}
		</SheetContent>
	</Sheet>
)
