import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet"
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
			className="gap-0 rounded-t-2xl md:mx-auto md:max-w-md"
			aria-describedby={undefined}
		>
			<SheetHeader className="px-5">
				<SheetTitle>Edit player</SheetTitle>
			</SheetHeader>
			<div className="overflow-y-auto px-5 pb-7">
				{player && (
					<EditPlayerForm
						key={player.id}
						player={player}
						players={players}
						onDone={onClose}
					/>
				)}
			</div>
		</SheetContent>
	</Sheet>
)
