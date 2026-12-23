import { type Mode, modeLabel } from "../../lib/modes"
import { monthName } from "../../lib/months"
import { plural } from "../../lib/plural"

type MatchCountParams = { mode: Mode; matchCount: number }

const matches = ({ mode, matchCount }: MatchCountParams) =>
	`${matchCount} ${modeLabel(mode)} ${plural({ count: matchCount, one: "match", other: "matches" })}`

export const totalCaption = matches

type MonthCaptionParams = MatchCountParams & { month: Date }

export const monthCaption = ({ month, ...counted }: MonthCaptionParams) =>
	[
		`ELO gained since 1 ${monthName(month)}`,
		...(counted.matchCount === 0 ? [] : [matches(counted)]),
	].join(" · ")

type IdleLineParams = { month: Date; names: string[] }

export const idleLine = ({ month, names }: IdleLineParams) =>
	`No match in ${monthName(month)}: ${names.join(", ")}`

export const emptyMonthLine = (month: Date) =>
	`No matches in ${monthName(month)} yet.`
