import { type Mode, modeLabel } from "../../lib/modes"
import { monthGenitive, monthLocative } from "../../lib/months"
import { plural } from "../../lib/plural"

const matches = (count: number) =>
	`${count} ${plural({ count, one: "zápas", few: "zápasy", many: "zápasů" })}`

type TotalCaptionParams = { mode: Mode; matchCount: number }

export const totalCaption = ({ mode, matchCount }: TotalCaptionParams) =>
	`Podle ELO · jen ze zápasů ${modeLabel(mode)} · ${matches(matchCount)}`

type MonthCaptionParams = { mode: Mode; matchCount: number; month: Date }

export const monthCaption = ({
	mode,
	matchCount,
	month,
}: MonthCaptionParams) =>
	matchCount === 0
		? `Zisk ELO od 1. ${monthGenitive(month)} · ${modeLabel(mode)}`
		: `Zisk ELO od 1. ${monthGenitive(month)} · ${matches(matchCount)} ${modeLabel(mode)}`

type IdleLineParams = { month: Date; names: string[] }

export const idleLine = ({ month, names }: IdleLineParams) =>
	`Bez zápasu v ${monthLocative(month)}: ${names.join(", ")}`

export const emptyMonthLine = (month: Date) =>
	`V ${monthLocative(month)} se zatím nehrálo.`

// "+16", "−16" with a real minus sign, and "±0".
export const signedGain = (gain: number) => {
	if (gain > 0) return `+${gain}`
	if (gain < 0) return `−${-gain}`
	return "±0"
}
