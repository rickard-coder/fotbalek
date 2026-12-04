import { Refusal } from "../refusal"
import { nameTaken } from "../services/check-player-name"

type RefuseConflictParams = { error: unknown; name?: string }

export const STALE_VERSION = "Tuhle věc mezitím někdo znovu změnil."

export const sqliteMessageOf = (error: unknown) => {
	const source =
		error instanceof Error && error.cause instanceof Error ? error.cause : error
	return source instanceof Error ? source.message : ""
}

export const refuseConflict = ({ error, name }: RefuseConflictParams) => {
	const message = sqliteMessageOf(error)
	if (/NOT NULL constraint failed: \w+\.version/.test(message)) {
		return new Refusal(409, STALE_VERSION)
	}
	if (
		name !== undefined &&
		message.includes("UNIQUE constraint failed: player.name_key")
	) {
		return new Refusal(409, nameTaken(name))
	}
	return error
}
