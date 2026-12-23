type RoundSlot = { round: number; slot: number }

type RoundsOfParams<Slot extends RoundSlot> = { bracket: Slot[] }

export const roundsOf = <Slot extends RoundSlot>({
	bracket,
}: RoundsOfParams<Slot>) => {
	const rounds = new Map<number, Slot[]>()
	for (const slot of bracket) {
		rounds.set(slot.round, [...(rounds.get(slot.round) ?? []), slot])
	}
	return [...rounds.entries()]
		.toSorted(([left], [right]) => left - right)
		.map(([round, slots]) => ({
			round,
			slots: slots.toSorted((left, right) => left.slot - right.slot),
		}))
}

type RoundNameParams = { round: number; rounds: number }

const ROUND_NAMES = ["Final", "Semifinal", "Quarterfinal"]
const SHORT_NAMES = ["F", "SF", "QF"]

const playersIn = ({ round, rounds }: RoundNameParams) =>
	2 ** (rounds - round + 1)

export const roundName = ({ round, rounds }: RoundNameParams) =>
	ROUND_NAMES[rounds - round] ?? `Round of ${playersIn({ round, rounds })}`

type SlotNameParams = RoundNameParams & { slot: number; slotCount: number }

export const slotName = ({
	round,
	rounds,
	slot,
	slotCount,
}: SlotNameParams) => {
	const name = roundName({ round, rounds })
	if (slotCount === 1) return name
	return ROUND_NAMES.includes(name)
		? `${name} ${slot + 1}`
		: `${name} · ${slot + 1}`
}

export const shortSlotName = ({
	round,
	rounds,
	slot,
	slotCount,
}: SlotNameParams) => {
	const short =
		SHORT_NAMES[rounds - round] ?? `R${playersIn({ round, rounds })}`
	return slotCount > 1 ? `${short} ${slot + 1}` : short
}

type PlaceInBracket = { round: number | null; slot: number | null }

// Names a match by its place in the bracket, for lists outside of it.
export const slotNames = <Slot extends RoundSlot>({
	bracket,
}: RoundsOfParams<Slot>) => {
	const rounds = roundsOf({ bracket })
	return ({ round, slot }: PlaceInBracket) =>
		round === null || slot === null
			? null
			: slotName({
					round,
					rounds: rounds.length,
					slot,
					slotCount: rounds[round - 1]?.slots.length ?? 1,
				})
}
