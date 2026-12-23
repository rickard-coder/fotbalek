import {
	currentRole,
	type Role,
	type RoleSwap,
	type Side,
} from "../../../worker/domain/positions"

type Seated = { id: string; role: Role | null }
type EndLineupParams = {
	blue: Seated[]
	orange: Seated[]
	roleSwaps: RoleSwap[]
}

// Each pair in the positions it finished in, Defense first, so a rematch starts there.
export const endLineup = ({ blue, orange, roleSwaps }: EndLineupParams) => {
	const idsOf = (side: Side, seats: Seated[]) =>
		seats
			.map((seat) => ({
				id: seat.id,
				role:
					seat.role && currentRole({ role: seat.role, side, swaps: roleSwaps }),
			}))
			.toSorted(
				(left, right) =>
					Number(left.role === "attack") - Number(right.role === "attack"),
			)
			.map((seat) => seat.id)
	return { blue: idsOf("blue", blue), orange: idsOf("orange", orange) }
}
