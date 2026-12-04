export const teamLabel = (names: string[]) =>
	names.length > 1
		? names.map((name) => name.split(" ")[0]).join(" & ")
		: names.join("")
