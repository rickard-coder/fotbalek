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

const ROUND_NAMES = ["Finále", "Semifinále", "Čtvrtfinále"]
const SHORT_NAMES = ["F", "SF", "ČF"]

export const roundName = ({ round, rounds }: RoundNameParams) =>
	ROUND_NAMES[rounds - round] ?? `${round}. kolo`

type SlotNameParams = RoundNameParams & { slot: number; slotCount: number }

export const slotName = ({ round, rounds, slot, slotCount }: SlotNameParams) =>
	slotCount > 1
		? `${roundName({ round, rounds })} ${slot + 1}`
		: roundName({ round, rounds })

export const shortSlotName = ({
	round,
	rounds,
	slot,
	slotCount,
}: SlotNameParams) => {
	const short = SHORT_NAMES[rounds - round]
	if (!short) return `${round}. kolo ${slot + 1}`
	return slotCount > 1 ? `${short} ${slot + 1}` : short
}
