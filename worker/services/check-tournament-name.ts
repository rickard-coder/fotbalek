import { cleanName } from "../domain/name-key"
import { Refusal } from "../refusal"

const NAME_LIMIT = 60

export const checkTournamentName = (name: string) => {
	const cleaned = cleanName(name)
	if (cleaned === "") throw new Refusal(400, "Enter a name.")
	if ([...cleaned].length > NAME_LIMIT) {
		throw new Refusal(400, `A name can have at most ${NAME_LIMIT} characters.`)
	}
	return cleaned
}
