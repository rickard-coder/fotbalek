type FormPairsParams<Item> = { items: Item[] }

export const formPairs = <Item>({ items }: FormPairsParams<Item>) => {
	const pairs: Item[][] = []
	for (let index = 0; index < items.length; index += 2) {
		pairs.push(items.slice(index, index + 2))
	}
	return pairs
}

type PlaceParams<Item> = { places: (Item | null)[]; item: Item }

// The partner stays, next to an empty place; a pair with nobody in it goes.
export const leavePair = <Item>({ places, item }: PlaceParams<Item>) =>
	formPairs({ items: places.map((held) => (held === item ? null : held)) })
		.filter((pair) => pair.some((held) => held !== null))
		.flat()

export const takePlace = <Item>({ places, item }: PlaceParams<Item>) => {
	const empty = places.indexOf(null)
	return empty === -1 ? [...places, item] : places.with(empty, item)
}

type ShuffleParams<Item> = { items: Item[]; random?: () => number }

export const shuffle = <Item>({
	items,
	random = Math.random,
}: ShuffleParams<Item>) => {
	const copy = [...items]
	for (let index = copy.length - 1; index > 0; index--) {
		const other = Math.floor(random() * (index + 1))
		;[copy[index], copy[other]] = [copy[other], copy[index]]
	}
	return copy
}
