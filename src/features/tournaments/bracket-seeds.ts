type SeedSlot = { a: string | null; b: string | null }

const leadingSeeds = (slotCount: number) => {
	let order = [1]
	while (order.length < slotCount) {
		const mirror = order.length * 2 + 1
		order = order.flatMap((seed, index) =>
			index % 2 === 0 ? [seed, mirror - seed] : [mirror - seed, seed],
		)
	}
	return order
}

type SeedsOfBracketParams = { firstRound: SeedSlot[] }

export const seedsOfBracket = ({ firstRound }: SeedsOfBracketParams) => {
	const size = firstRound.length * 2
	const seeds: (string | null)[] = Array(size).fill(null)
	leadingSeeds(firstRound.length).forEach((seed, slot) => {
		seeds[seed - 1] = firstRound[slot].a
		seeds[size - seed] = firstRound[slot].b
	})
	return seeds.filter((id) => id !== null)
}

type SwapSeedsParams = { seeds: string[]; first: string; second: string }

export const swapSeeds = ({ seeds, first, second }: SwapSeedsParams) =>
	seeds.map((id) => (id === first ? second : id === second ? first : id))
