import { Link } from "@tanstack/react-router"
import { PlayerAvatar } from "@/components/player-avatar"
import type { PlayerProfile } from "@/lib/api-types"
import { initialsOf } from "@/lib/initials"

type RelationRowProps = {
	playerId: string
	name: string
	label: string
	figure: string
}

const RelationRow = ({ playerId, name, label, figure }: RelationRowProps) => (
	<Link
		to="/hraci/$id"
		params={{ id: playerId }}
		className="flex items-center gap-3 border-t px-4 py-2.5 first:border-t-0"
	>
		<PlayerAvatar initials={initialsOf(name)} />
		<span className="flex flex-1 flex-col">
			<span className="text-xs text-muted-foreground">{label}</span>
			<span className="font-medium">{name}</span>
		</span>
		<span className="font-mono text-[13px] font-semibold">{figure}</span>
	</Link>
)

type ProfileRelationsProps = Pick<
	PlayerProfile,
	"bestTeammate" | "toughestOpponent"
>

export const ProfileRelations = ({
	bestTeammate,
	toughestOpponent,
}: ProfileRelationsProps) => {
	if (!bestTeammate && !toughestOpponent) return null

	return (
		<section className="overflow-hidden rounded-xl border shadow-xs">
			{bestTeammate && (
				<RelationRow
					playerId={bestTeammate.playerId}
					name={bestTeammate.name}
					label="Nejlepší spoluhráč"
					figure={`${bestTeammate.won} z ${bestTeammate.played} vyhraných`}
				/>
			)}
			{toughestOpponent && (
				<RelationRow
					playerId={toughestOpponent.playerId}
					name={toughestOpponent.name}
					label="Největší soupeř"
					figure={`vzájemně ${toughestOpponent.won}:${toughestOpponent.lost}`}
				/>
			)}
		</section>
	)
}
