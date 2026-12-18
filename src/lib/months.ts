// Each month as the switch names it, "od 1. …" and "v …", from January on.
const MONTHS = [
	["Leden", "ledna", "lednu"],
	["Únor", "února", "únoru"],
	["Březen", "března", "březnu"],
	["Duben", "dubna", "dubnu"],
	["Květen", "května", "květnu"],
	["Červen", "června", "červnu"],
	["Červenec", "července", "červenci"],
	["Srpen", "srpna", "srpnu"],
	["Září", "září", "září"],
	["Říjen", "října", "říjnu"],
	["Listopad", "listopadu", "listopadu"],
	["Prosinec", "prosince", "prosinci"],
] as const

const monthOf = (date: Date) => MONTHS[date.getMonth()]!

// Midnight on the 1st by the device's clock, where the viewer's month begins.
export const monthStart = (now: Date) =>
	new Date(now.getFullYear(), now.getMonth(), 1).getTime()

export const monthName = (date: Date) => monthOf(date)[0]

export const monthGenitive = (date: Date) => monthOf(date)[1]

export const monthLocative = (date: Date) => monthOf(date)[2]
