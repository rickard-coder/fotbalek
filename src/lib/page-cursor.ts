export type PageCursor = {
	before: number
	beforeCreatedAt?: number
	beforeId: string
}

type NextCursorParams<Item> = {
	page: Item[]
	size: number
	timeOf: (item: Item) => number
	// For a list that orders items with the same time by when they were entered.
	createdAtOf?: (item: Item) => number
	idOf: (item: Item) => string
}

export const nextCursor = <Item>({
	page,
	size,
	timeOf,
	createdAtOf,
	idOf,
}: NextCursorParams<Item>): PageCursor | undefined => {
	const last = page.at(-1)
	if (page.length < size || !last) return undefined
	return {
		before: timeOf(last),
		...(createdAtOf ? { beforeCreatedAt: createdAtOf(last) } : {}),
		beforeId: idOf(last),
	}
}
