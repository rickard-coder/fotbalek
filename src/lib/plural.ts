type PluralParams = { count: number; one: string; other: string }

export const plural = ({ count, one, other }: PluralParams) =>
	count === 1 ? one : other
