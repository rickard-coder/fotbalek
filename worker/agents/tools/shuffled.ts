export const shuffled = <Item>(items: Item[]) => {
	const drawn = [...items]
	for (let index = drawn.length - 1; index > 0; index--) {
		const other = Math.floor(Math.random() * (index + 1))
		;[drawn[index], drawn[other]] = [drawn[other]!, drawn[index]!]
	}
	return drawn
}
