export const FORMATS = [
	{
		id: "round_robin",
		label: "Každý s každým",
		hint: "Všichni proti všem, vyhrává nejvíc bodů",
	},
	{ id: "knockout", label: "Pavouk", hint: "Vyřazovací, nejrychlejší" },
	{
		id: "group_knockout",
		label: "Skupina + pavouk",
		hint: "Nejdřív každý s každým, nejlepší čtyři do pavouka",
	},
] as const

export type TournamentFormat = (typeof FORMATS)[number]["id"]

export const formatLabel = (format: TournamentFormat) =>
	FORMATS.find(({ id }) => id === format)?.label ?? format
