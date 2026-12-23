import { Ellipsis } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type ActionsMenuProps = { children: ReactNode }

// The ⋯ button of a screen. Items that open a dialog only set state in their
// onSelect; the dialog itself lives outside the menu.
export const ActionsMenu = ({ children }: ActionsMenuProps) => (
	<DropdownMenu>
		<DropdownMenuTrigger asChild>
			<Button
				variant="outline"
				size="icon"
				className="h-10 w-11"
				aria-label="More actions"
			>
				<Ellipsis />
			</Button>
		</DropdownMenuTrigger>
		<DropdownMenuContent
			align="end"
			className="w-64 [&_[data-slot=dropdown-menu-item]]:min-h-10"
		>
			{children}
		</DropdownMenuContent>
	</DropdownMenu>
)
