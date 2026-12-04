export const firstNames = (names: string[]) =>
	names.map((name) => name.split(" ")[0]).join(" & ")
