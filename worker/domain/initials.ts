export const initialsOf = (name: string) => {
	const words = name.trim().split(/\s+/)
	const letters =
		words.length > 1
			? words.slice(0, 2).map((word) => Array.from(word)[0])
			: Array.from(words[0] ?? "").slice(0, 2)
	return letters.join("").toLocaleUpperCase("cs")
}
