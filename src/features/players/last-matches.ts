import { plural } from "../../lib/plural"

export const lastMatchesLabel = (count: number) =>
	plural({
		count,
		one: "poslední zápas",
		few: `poslední ${count} zápasy`,
		many: `posledních ${count} zápasů`,
	})
