type PluralParams = { count: number; one: string; few: string; many: string }

export const plural = ({ count, one, few, many }: PluralParams) => {
	if (count === 1) return one
	if (count >= 2 && count <= 4) return few
	return many
}
