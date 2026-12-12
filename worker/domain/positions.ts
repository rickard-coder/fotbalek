import type { FinishedMatch } from "./elo"

export const ROLES = ["defense", "attack"] as const

export type Role = (typeof ROLES)[number]
export type Side = "blue" | "orange"
export type GoalDefenders = { blue: string | null; orange: string | null }
export type GoalEntry = { side: Side; defenders: GoalDefenders }

export type PositionedMatch = FinishedMatch & {
	// The role each player held at the end of the match; players without one are absent.
	roles: Record<string, Role>
	// Who defended on each side when each goal fell; empty when not recorded.
	goals: GoalEntry[]
}

type GoalsOfParams = { goalLog: Side[]; goalDefenders: GoalDefenders[] }

// The per-goal positions only count while they line up one-to-one with the goal log.
export const goalsOf = ({ goalLog, goalDefenders }: GoalsOfParams) =>
	goalLog.length === goalDefenders.length
		? goalLog.map((side, index) => ({
				side,
				defenders: goalDefenders[index]!,
			}))
		: []
