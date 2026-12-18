import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { PlayerAvatar } from "@/components/player-avatar"

type RankedRowProps = {
	playerId: string
	rank: number
	initials: string
	name: string
	won: number
	lost: number
	// The right-hand column: the rating or the month's gain, and what goes under it.
	children: ReactNode
}

export const RankedRow = ({
	playerId,
	rank,
	initials,
	name,
	won,
	lost,
	children,
}: RankedRowProps) => (
	<li className="border-t">
		<Link
			to="/hraci/$id"
			params={{ id: playerId }}
			className="flex items-center gap-3 px-4 py-[9px]"
		>
			<span className="w-3.5 text-right font-mono text-[13px] text-muted-foreground">
				{rank}
			</span>
			<PlayerAvatar initials={initials} />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-medium">{name}</span>
				<span className="text-xs text-muted-foreground">
					{won} V · {lost} P
				</span>
			</span>
			<span className="flex flex-col items-end gap-1">{children}</span>
		</Link>
	</li>
)
