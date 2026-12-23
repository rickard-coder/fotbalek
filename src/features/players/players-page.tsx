import { Pencil, Plus } from "lucide-react"
import { useState } from "react"
import { LoadError } from "@/components/load-error"
import { PlayerAvatar } from "@/components/player-avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { filterPlayers } from "@/features/match-setup/name-filter"
import { usePlayers } from "@/features/match-setup/use-players"
import type { PlayerListItem } from "@/lib/api-types"
import { initialsOf } from "@/lib/initials"
import { mayEditPlayer } from "@/lib/permissions"
import { useMe } from "@/lib/use-me"
import { AddPlayerDialog } from "./add-player-dialog"
import { EditPlayerSheet } from "./edit-player-sheet"

export const PlayersPage = () => {
	const me = useMe()
	const players = usePlayers()
	const [typed, setTyped] = useState("")
	const [adding, setAdding] = useState(false)
	const [editing, setEditing] = useState<PlayerListItem | null>(null)
	const all = players.data ?? []
	const shown = filterPlayers({ players: all, typed })

	return (
		<>
			<div className="flex items-center justify-between gap-2">
				<h1 className="text-lg font-semibold">Players</h1>
				{me.data && (
					<Button variant="outline" onClick={() => setAdding(true)}>
						<Plus />
						Add
					</Button>
				)}
			</div>
			<Input
				aria-label="Search players"
				placeholder="Search players"
				value={typed}
				onChange={(event) => setTyped(event.target.value)}
			/>
			{players.isError && (
				<LoadError error={players.error} onRetry={players.refetch} />
			)}
			{players.isSuccess && shown.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					Nobody found.
				</p>
			)}
			<ul>
				{shown.map((player) => (
					<li
						key={player.id}
						className="flex h-[54px] items-center gap-3 border-b border-muted"
					>
						<PlayerAvatar initials={initialsOf(player.name)} />
						<div className="flex min-w-0 flex-1 flex-col">
							<span className="truncate font-medium">{player.name}</span>
							{player.hasAccount && (
								<span className="text-xs text-muted-foreground">
									Has an account
								</span>
							)}
						</div>
						{mayEditPlayer({ viewer: me.data, player }) && (
							<Button
								variant="ghost"
								size="icon"
								className="size-11"
								aria-label={`Edit ${player.name}`}
								onClick={() => setEditing(player)}
							>
								<Pencil />
							</Button>
						)}
					</li>
				))}
			</ul>
			<AddPlayerDialog open={adding} onOpenChange={setAdding} />
			<EditPlayerSheet
				player={editing}
				players={all}
				onClose={() => setEditing(null)}
			/>
		</>
	)
}
