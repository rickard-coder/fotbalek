export type PageCursor = { before: number; beforeId: string }

type NextCursorParams<Item> = {
	page: Item[]
	size: number
	timeOf: (item: Item) => number
	idOf: (item: Item) => string
}

export const nextCursor = <Item>({
	page,
	size,
	timeOf,
	idOf,
}: NextCursorParams<Item>): PageCursor | undefined => {
	const last = page.at(-1)
	if (page.length < size || !last) return undefined
	return { before: timeOf(last), beforeId: idOf(last) }
}
