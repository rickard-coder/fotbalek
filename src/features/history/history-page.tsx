import { useInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { api, failure } from "@/lib/api"
import { groupByDay } from "@/lib/group-by-day"
import { nextCursor, type PageCursor } from "@/lib/page-cursor"
import { useMe } from "@/lib/use-me"
import { useUndoChange } from "@/lib/use-undo-change"
import { actionIcon, undoLabel } from "./action-display"
import { whenLabel } from "./when-label"

export const HistoryPage = () => {
	const me = useMe()
	const undo = useUndoChange()
	const list = useInfiniteQuery({
		queryKey: ["history"],
		initialPageParam: undefined as PageCursor | undefined,
		queryFn: async ({ pageParam }) => {
			const response = await api.api.history.$get({
				query: pageParam ?? {},
			})
			if (!response.ok) throw await failure(response)
			return response.json()
		},
		getNextPageParam: (last) =>
			nextCursor({
				page: last,
				size: 50,
				timeOf: (item) => item.at,
				idOf: (item) => item.id,
			}),
	})

	const now = Date.now()
	const entries = list.data?.pages.flat() ?? []
	const groups = groupByDay({ items: entries, tsOf: (entry) => entry.at, now })

	return (
		<>
			<div className="flex items-center gap-1">
				<Link
					to="/zapasy"
					aria-label="Zpět na zápasy"
					className="-ml-2 p-2 text-muted-foreground"
				>
					<ChevronLeft className="size-5" />
				</Link>
				<h1 className="text-lg font-semibold">Historie změn</h1>
			</div>
			<p className="text-[13px] text-muted-foreground">
				Každá úprava a smazání se tu zapíše. Co se pokazí, jde jedním klepnutím
				vrátit, smazané věci až 30 dní.
			</p>
			{list.isError && (
				<p className="text-sm text-destructive">{list.error.message}</p>
			)}
			{list.data && entries.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					Zatím se nic nezměnilo.
				</p>
			)}
			{groups.map((group) => (
				<section key={group.label} className="flex flex-col">
					<h2 className="mb-1 text-[13px] font-semibold text-muted-foreground">
						{group.label}
					</h2>
					{group.items.map((entry) => {
						const Icon = actionIcon(entry)
						return (
							<div
								key={entry.id}
								className="flex items-center gap-3 border-t py-2.5"
							>
								<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
									<Icon className="size-[15px]" aria-hidden="true" />
								</span>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="text-sm">{entry.summary}</span>
									<span className="text-xs text-muted-foreground">
										{entry.actorName} · {whenLabel({ at: entry.at, now })}
									</span>
								</span>
								{me.data && entry.undoable && (
									<Button
										variant="outline"
										size="sm"
										disabled={undo.isPending}
										onClick={() => undo.mutate(entry.id)}
									>
										{undoLabel(entry.action)}
									</Button>
								)}
							</div>
						)
					})}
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
