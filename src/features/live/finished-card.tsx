import { Link } from "@tanstack/react-router"
import { Trophy, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useStartLive } from "@/features/match-setup/use-start-live"
import type { LiveMatch } from "@/lib/api-types"
import { cn } from "@/lib/utils"
import { winLine } from "@/lib/win-line"
import { RatingChangeList } from "./rating-change-list"
import { useTapGuard } from "./use-tap-guard"

type FinishedCardProps = {
	match: LiveMatch
	signedIn: boolean
	mayReopen: boolean
	busy: boolean
	onReopen: () => void
}

const namesOf = (seats: LiveMatch["blue"]) => seats.map((seat) => seat.name)
const idsOf = (seats: LiveMatch["blue"]) => seats.map((seat) => seat.id)

export const FinishedCard = ({
	match,
	signedIn,
	mayReopen,
	busy,
	onReopen,
}: FinishedCardProps) => {
	const rematch = useStartLive()
	const guarded = useTapGuard()
	// A tournament match goes back to its tournament; a rematch would be outside it.
	const { tournament } = match
	const offersRematch = signedIn && tournament === null

	return (
		<div
			className={cn(
				"flex flex-col gap-2.5 rounded-xl border px-4 py-3",
				guarded && "pointer-events-none",
			)}
		>
			<span className="inline-flex items-center gap-2 text-[15px] font-semibold">
				<Trophy className="size-[18px] shrink-0" aria-hidden="true" />
				<span className="min-w-0 wrap-anywhere">
					{winLine({
						...match,
						blue: namesOf(match.blue),
						orange: namesOf(match.orange),
					})}
				</span>
			</span>
			<RatingChangeList match={match} />
			<div className="mt-0.5 grid grid-cols-2 gap-2">
				{tournament && (
					<Button asChild className="h-11">
						<Link to="/turnaje/$id" params={{ id: tournament.id }}>
							Tournament
						</Link>
					</Button>
				)}
				{offersRematch && (
					<Button
						className="h-11"
						disabled={rematch.isPending}
						onClick={() =>
							rematch.mutate({
								mode: match.mode,
								blue: idsOf(match.blue),
								orange: idsOf(match.orange),
							})
						}
					>
						Rematch
					</Button>
				)}
				<Button
					asChild
					variant="outline"
					className={tournament || offersRematch ? "h-11" : "col-span-2 h-11"}
				>
					<Link to="/">Home</Link>
				</Button>
				{mayReopen && (
					<Button
						variant="secondary"
						className="col-span-2 h-11"
						disabled={busy}
						onClick={onReopen}
					>
						<Undo2 />
						Undo goal
					</Button>
				)}
			</div>
		</div>
	)
}
