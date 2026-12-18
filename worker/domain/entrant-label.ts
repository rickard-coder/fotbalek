import { shortNames } from "./short-names"

type EntrantLabelParams = {
	names: string[]
	// Everyone shown next to the entrant; it may list the entrant's own names.
	among: string[]
}

// A lone player by full name; a pair by short names, told apart from
// namesakes anywhere in the tournament.
export const entrantLabel = ({ names, among }: EntrantLabelParams) => {
	if (names.length < 2) return names.join("")
	const others = among.filter((name) => !names.includes(name))
	return shortNames([...names, ...others])
		.slice(0, names.length)
		.join(" & ")
}
