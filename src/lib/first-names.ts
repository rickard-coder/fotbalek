import { shortNames } from "../../worker/domain/short-names"

type SideNamesParams = { blue: string[]; orange: string[] }

// Both sides by short names, told apart across the whole match.
export const sideNames = ({ blue, orange }: SideNamesParams) => {
	const short = shortNames([...blue, ...orange])
	return {
		blue: short.slice(0, blue.length).join(" & "),
		orange: short.slice(blue.length).join(" & "),
	}
}
