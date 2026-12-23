import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ModeToggle } from "@/features/match-setup/mode-toggle"
import { useLeague } from "@/lib/league"
import { MATCH_MODES, modeLabel } from "@/lib/modes"
import { monthName, monthStart } from "@/lib/months"
import { oneOf, useTabState } from "@/lib/use-tab-state"
import {
	emptyMonthLine,
	idleLine,
	monthCaption,
	totalCaption,
} from "./captions"
import { LeaderboardList } from "./leaderboard-list"
import { MonthList } from "./month-list"
import { PeriodToggle } from "./period-toggle"
import { useLeaderboard } from "./use-leaderboard"
import { useMonthLeaderboard } from "./use-month-leaderboard"

const parsePeriod = oneOf(["total", "month"])

export const LeaderboardPage = () => {
	const [league, setLeague] = useLeague()
	const [period, setPeriod] = useTabState({
		key: "leaderboard-period",
		parse: parsePeriod,
	})
	const leaderboard = useLeaderboard({ mode: league, watch: true })
	// This month in Prague, read again on each render.
	const now = new Date()
	const month = useMonthLeaderboard({
		league,
		since: monthStart(now),
		enabled: period === "month",
	})
	const data = leaderboard.data
	const shown = period === "total" ? leaderboard : month
	const monthData = month.data
	const monthEmpty = monthData?.rows.length === 0

	return (
		<Card className="gap-0 overflow-hidden py-0 shadow-xs">
			<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3 pb-2.5">
				<h1 className="text-[15px] font-semibold tracking-tight">
					Leaderboard
				</h1>
				<PeriodToggle
					value={period}
					monthLabel={monthName(now)}
					onChange={setPeriod}
				/>
			</div>
			<div className="flex flex-col gap-2 px-4 pb-3">
				<ModeToggle
					label="League"
					modes={MATCH_MODES}
					value={league}
					onChange={setLeague}
				/>
				{period === "total" && data && (
					<span className="text-xs text-muted-foreground">
						{totalCaption({ mode: league, matchCount: data.matchCount })}
					</span>
				)}
				{period === "month" && monthData && (
					<span className="text-xs text-muted-foreground">
						{monthCaption({
							mode: league,
							matchCount: monthData.matchCount,
							month: now,
						})}
					</span>
				)}
			</div>
			{shown.isError && (
				<p className="px-4 pb-4 text-sm text-destructive">
					{shown.error.message}
				</p>
			)}
			{period === "total" && (
				<>
					{data?.rows.length === 0 && (
						<p className="border-t px-4 py-6 text-center text-sm text-muted-foreground">
							No {modeLabel(league)} matches yet.
						</p>
					)}
					{data && <LeaderboardList rows={data.rows} />}
				</>
			)}
			{period === "month" && monthEmpty && (
				<div className="flex flex-col items-center gap-3 border-t px-4 pt-7 pb-6 text-center">
					<p className="text-sm text-muted-foreground">{emptyMonthLine(now)}</p>
					<Button
						variant="outline"
						className="px-3.5 text-[13px]"
						onClick={() => setPeriod("total")}
					>
						Show all time
					</Button>
				</div>
			)}
			{period === "month" && monthData && !monthEmpty && (
				<>
					<MonthList rows={monthData.rows} />
					{monthData.idle.length > 0 && (
						<p className="border-t px-4 pt-2.5 pb-3 text-xs text-muted-foreground">
							{idleLine({ month: now, names: monthData.idle })}
						</p>
					)}
				</>
			)}
		</Card>
	)
}
