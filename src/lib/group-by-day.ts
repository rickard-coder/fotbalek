import { dayLabel } from "./format"

type GroupByDayParams<Item> = {
	items: Item[]
	tsOf: (item: Item) => number
	now: number
}

export const groupByDay = <Item>({
	items,
	tsOf,
	now,
}: GroupByDayParams<Item>) => {
	const groups: { label: string; items: Item[] }[] = []
	for (const item of items) {
		const label = dayLabel({ ts: tsOf(item), now })
		const last = groups.at(-1)
		if (last?.label === label) last.items.push(item)
		else groups.push({ label, items: [item] })
	}
	return groups
}
