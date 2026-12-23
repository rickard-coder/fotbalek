import { Button } from "@/components/ui/button"

type LoadMoreProps = {
	list: {
		error: Error | null
		hasNextPage: boolean
		isFetchingNextPage: boolean
		isFetchNextPageError: boolean
		fetchNextPage: () => unknown
	}
}

// The end of a paged list. A page that failed to load says so here, next to
// the button, not at the top of a list that is long by then.
export const LoadMore = ({ list }: LoadMoreProps) => {
	if (!list.hasNextPage) return null
	return (
		<div className="flex flex-col gap-2">
			{list.isFetchNextPageError && (
				<p role="alert" className="text-center text-sm text-destructive">
					{list.error?.message}
				</p>
			)}
			<Button
				variant="outline"
				className="h-11"
				disabled={list.isFetchingNextPage}
				onClick={() => list.fetchNextPage()}
			>
				{list.isFetchingNextPage ? "Loading…" : "Load older"}
			</Button>
		</div>
	)
}
