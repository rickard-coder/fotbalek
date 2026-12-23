import type { Role } from "../../worker/domain/positions"

const LABELS = {
	defense: "Defense",
	attack: "Attack",
} satisfies Record<Role, string>

const SHORT = { defense: "D", attack: "A" } satisfies Record<Role, string>

export const positionLabel = (role: Role) => LABELS[role]

export const positionShort = (role: Role) => SHORT[role]
