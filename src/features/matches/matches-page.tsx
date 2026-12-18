import { useInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { History } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { api, failure } from "@/lib/api"
import { groupByDay } from "@/lib/group-by-day"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { nextCursor, type PageCursor } from "@/lib/page-cursor"
import { useMe } from "@/lib/use-me"
import { cn } from "@/lib/utils"
import { MatchRow } from "./match-row"
import { useTournaments } from "./use-tournaments"

const FILTERS = [
	{ value: "all", label: "Vše" },
	...MATCH_MODES.map((mode) => ({ value: mode, label: modeLabel(mode) })),
	{ value: "tournament", label: "Turnaj" },
] as const

type Filter = (typeof FILTERS)[number]["value"]

export const MatchesPage = () => {
	const me = useMe()
	const tournaments = useTournaments()
	const [filter, setFilter] = useState<Filter>("all")
	const mode = MATCH_MODES.find((listed) => listed === filter)
	const inTournament = filter === "tournament"

	const list = useInfiniteQuery({
		queryKey: ["matches", filter],
		initialPageParam: undefined as PageCursor | undefined,
		queryFn: async ({ pageParam }) => {
			const response = await api.api.matches.$get({
				query: {
					...(mode ? { mode } : {}),
					...(inTournament ? { tournament: "any" } : {}),
					...(pageParam ?? {}),
				},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		getNextPageParam: (last) =>
			nextCursor({
				page: last,
				size: 50,
				timeOf: (item) => item.playedAt,
				createdAtOf: (item) => item.createdAt,
				idOf: (item) => item.id,
			}),
	})

	const tournamentNames = new Map(
		(tournaments.data ?? []).map((listed) => [listed.id, listed.name]),
	)
	const matches = list.data?.pages.flat() ?? []
	const groups = groupByDay({
		items: matches,
		tsOf: (match) => match.playedAt,
		now: Date.now(),
	})

	return (
		<>
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-semibold">Zápasy</h1>
				<Link
					to="/historie"
					className="inline-flex items-center gap-1.5 text-[13px] font-medium"
				>
					<History className="size-4" aria-hidden="true" />
					Historie změn
				</Link>
			</div>
			{/* One row that scrolls sideways to the screen edge, scrollbar hidden. */}
			<div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{FILTERS.map(({ value, label }) => (
					<button
						key={value}
						type="button"
						aria-pressed={filter === value}
						onClick={() => setFilter(value)}
						className={cn(
							"h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap",
							filter === value &&
								"border-primary bg-primary text-primary-foreground",
						)}
					>
						{label}
					</button>
				))}
			</div>
			{list.isError && (
				<p className="text-sm text-destructive">{list.error.message}</p>
			)}
			{list.data && matches.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					Zatím žádný zápas.
				</p>
			)}
			{groups.map((group) => (
				<section key={group.label} className="flex flex-col">
					<h2 className="mb-1 text-[13px] font-semibold text-muted-foreground">
						{group.label}
					</h2>
					{group.items.map((match) => (
						<MatchRow
							key={match.id}
							match={match}
							tournamentName={
								match.tournamentId
									? (tournamentNames.get(match.tournamentId) ?? "Turnaj")
									: null
							}
							viewer={me.data}
						/>
					))}
				</section>
			))}
			{list.hasNextPage && (
				<Button
					variant="outline"
					className="h-11"
					disabled={list.isFetchingNextPage}
					onClick={() => list.fetchNextPage()}
				>
					Načíst starší
				</Button>
			)}
		</>
	)
}
