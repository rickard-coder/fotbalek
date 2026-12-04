import type { ResultMatch } from "./standings"

export type BracketMatch = ResultMatch & { round: number; slot: number }

export type BracketSlot = {
	round: number
	slot: number
	a: string | null
	b: string | null
	winner: string | null
	matchId: string | null
	walkover: boolean
}

const GROUP_BRACKET_SIZE = 4

type Side = { id: string | null; settled: boolean }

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

const firstRoundSides = (seeds: string[]) => {
	const size = 2 ** Math.ceil(Math.log2(seeds.length))
	return leadingSeeds(size / 2)
		.flatMap((seed) => [seed, size + 1 - seed])
		.map((seed) => ({ id: seeds[seed - 1] ?? null, settled: true }))
}

type ResolveSlotParams = {
	round: number
	a: Side
	b: Side
	match: BracketMatch | undefined
	withdrawn: Set<string>
}

const resolveSlot = ({ round, a, b, match, withdrawn }: ResolveSlotParams) => {
	const open = { winner: null, matchId: null, walkover: false, settled: false }
	if (match) {
		const winner =
			match.scoreBlue > match.scoreOrange
				? match.blueEntrantId
				: match.orangeEntrantId
		return { winner, matchId: match.id, walkover: false, settled: true }
	}
	if (!a.settled || !b.settled) {
		return open
	}
	const present = [a.id, b.id].filter((id) => id !== null)
	if (round === 1 && present.length === 1) {
		return {
			winner: present[0],
			matchId: null,
			walkover: false,
			settled: true,
		}
	}
	const staying = present.filter((id) => !withdrawn.has(id))
	if (staying.length === 2) {
		return open
	}
	return {
		winner: staying[0] ?? null,
		matchId: null,
		walkover: true,
		settled: true,
	}
}

type DeriveBracketParams = {
	seeds: string[]
	matches: BracketMatch[]
	withdrawn: Set<string>
}

export const deriveBracket = ({
	seeds,
	matches,
	withdrawn,
}: DeriveBracketParams) => {
	const slots: BracketSlot[] = []
	if (seeds.length < 2) {
		return slots
	}
	let sides: Side[] = firstRoundSides(seeds)
	for (let round = 1; sides.length > 1; round += 1) {
		const next: Side[] = []
		for (let slot = 0; slot < sides.length / 2; slot += 1) {
			const a = sides[2 * slot]
			const b = sides[2 * slot + 1]
			const match = matches.find(
				(played) => played.round === round && played.slot === slot,
			)
			const { settled, ...outcome } = resolveSlot({
				round,
				a,
				b,
				match,
				withdrawn,
			})
			slots.push({ round, slot, a: a.id, b: b.id, ...outcome })
			next.push({ id: outcome.winner, settled })
		}
		sides = next
	}
	return slots
}

type BracketSeedsParams = {
	format: "round_robin" | "knockout" | "group_knockout"
	entrants: { id: string; seed: number }[]
	groupStandings: { entrantId: string }[]
	bracketOrder: string[] | null
}

export const bracketSeeds = ({
	format,
	entrants,
	groupStandings,
	bracketOrder,
}: BracketSeedsParams) => {
	if (format === "round_robin") {
		return []
	}
	if (bracketOrder) {
		return bracketOrder
	}
	if (format === "knockout") {
		return entrants.toSorted((x, y) => x.seed - y.seed).map(({ id }) => id)
	}
	return groupStandings
		.slice(0, GROUP_BRACKET_SIZE)
		.map(({ entrantId }) => entrantId)
}

type CanEditBracketResultParams = {
	slots: BracketSlot[]
	matchId: string
	newWinner: string | null
}

export const canEditBracketResult = ({
	slots,
	matchId,
	newWinner,
}: CanEditBracketResultParams) => {
	const edited = slots.find((slot) => slot.matchId === matchId)
	if (!edited || edited.winner === newWinner) {
		return true
	}
	return !slots.some(
		(later) =>
			later.round > edited.round &&
			later.slot ===
				Math.floor(edited.slot / 2 ** (later.round - edited.round)) &&
			later.matchId !== null,
	)
}
