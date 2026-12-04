import { cleanName } from "../domain/name-key"
import { Refusal } from "../refusal"

const NAME_LIMIT = 60

export const checkTournamentName = (name: string) => {
	const cleaned = cleanName(name)
	if ([...cleaned].length > NAME_LIMIT) {
		throw new Refusal(400, `Název může mít nejvýš ${NAME_LIMIT} znaků.`)
	}
	return cleaned
}
