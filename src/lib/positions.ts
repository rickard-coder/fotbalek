import type { Role } from "../../worker/domain/positions"

const LABELS = {
	defense: "Obrana",
	attack: "Útok",
} satisfies Record<Role, string>

const SHORT = { defense: "O", attack: "Ú" } satisfies Record<Role, string>

export const positionLabel = (role: Role) => LABELS[role]

export const positionShort = (role: Role) => SHORT[role]
