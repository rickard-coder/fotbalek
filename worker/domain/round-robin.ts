type PairingsParams = { entrantIds: string[] }

export const pairings = ({ entrantIds }: PairingsParams) => {
	const circle =
		entrantIds.length % 2 === 0 ? entrantIds : [...entrantIds, null]
	const [fixed, ...rest] = circle
	const pairs: [string, string][] = []
	for (let round = 0; round < circle.length - 1; round += 1) {
		const turn = rest.length - round
		const order = [fixed, ...rest.slice(turn), ...rest.slice(0, turn)]
		for (let index = 0; index < order.length / 2; index += 1) {
			const blue = order[index]
			const orange = order[order.length - 1 - index]
			if (blue !== null && orange !== null) {
				pairs.push([blue, orange])
			}
		}
	}
	return pairs
}
