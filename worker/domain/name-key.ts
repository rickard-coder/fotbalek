export const cleanName = (name: string) =>
	name.normalize("NFC").trim().replace(/\s+/g, " ")

export const nameKey = (name: string) => cleanName(name).toLocaleLowerCase("cs")
