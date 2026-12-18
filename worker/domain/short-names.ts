const timesIn = (values: string[], value: string) =>
	values.filter((listed) => listed === value).length

// Each name as its first word. Where a first word repeats in the list, the
// surname's initial tells them apart ("Honza N.", "Honza M."); a name with no
// second word, or whose initial still repeats, stays whole.
export const shortNames = (fullNames: string[]) => {
	const words = fullNames.map((name) => name.split(" "))
	const firsts = words.map(([first]) => first)
	const short = words.map(([first, second], index) => {
		if (timesIn(firsts, first) === 1) return first
		return second ? `${first} ${Array.from(second)[0]}.` : fullNames[index]
	})
	return short.map((name, index) =>
		timesIn(short, name) === 1 ? name : fullNames[index],
	)
}
