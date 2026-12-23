import { useLayoutEffect, useRef, useState } from "react"
import { formatMoment } from "@/lib/format"
import { cn } from "@/lib/utils"

export type EloSeriesPoint = {
	matchId: string
	playedAt: number
	rating: number
}

export type EloSeries = {
	playerId: string
	name: string
	color: string
	// Dashed once the colours start over, so no two lines look the same.
	dashed: boolean
	points: EloSeriesPoint[]
}

export const SERIES_COLORS = [
	"oklch(0.55 0.18 255)",
	"oklch(0.63 0.19 40)",
	"oklch(0.55 0.15 155)",
	"oklch(0.56 0.21 315)",
	"oklch(0.6 0.14 95)",
	"oklch(0.56 0.15 200)",
	"oklch(0.5 0.02 285)",
	"oklch(0.63 0.2 20)",
	"oklch(0.61 0.17 130)",
	"oklch(0.55 0.16 280)",
] as const

type SeriesLookParams = { index: number }

export const seriesLook = ({ index }: SeriesLookParams) => ({
	color: SERIES_COLORS[index % SERIES_COLORS.length]!,
	dashed: index >= SERIES_COLORS.length,
})

type EloHistoryChartProps = {
	series: EloSeries[]
	// The player whose line stands out; null shows all of them alike.
	picked: string | null
	onPick: (playerId: string | null) => void
}

const LEFT = 38
const RIGHT_PAD = 10
const TOP = 12
const HEIGHT = 240
const BOTTOM = HEIGHT - 26
const DEFAULT_WIDTH = 326
const DAY_MS = 86_400_000

const fullDayLabel = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Europe/Prague",
	day: "numeric",
	month: "short",
	year: "numeric",
})

const boundsOf = (series: EloSeries[]) => {
	const values = series.flatMap((line) =>
		line.points.map((point) => point.rating),
	)
	if (values.length === 0) return { low: 950, high: 1050 }
	const low = Math.floor((Math.min(...values) - 10) / 50) * 50
	const high = Math.max(
		Math.ceil((Math.max(...values) + 10) / 50) * 50,
		low + 50,
	)
	return { low, high }
}

export const EloHistoryChart = ({
	series,
	picked,
	onPick,
}: EloHistoryChartProps) => {
	const box = useRef<HTMLDivElement>(null)
	const [width, setWidth] = useState(DEFAULT_WIDTH)
	useLayoutEffect(() => {
		const element = box.current
		if (!element) return
		const measure = () => setWidth(element.clientWidth || DEFAULT_WIDTH)
		measure()
		const observer = new ResizeObserver(measure)
		observer.observe(element)
		return () => observer.disconnect()
	}, [])

	const RIGHT = width - RIGHT_PAD
	const { low, high } = boundsOf(series)
	const times = series.flatMap((line) =>
		line.points.map((point) => point.playedAt),
	)
	if (times.length === 0) return null
	const firstAt = Math.min(...times)
	const lastAt = Math.max(...times)
	const single = firstAt === lastAt
	const from = single ? firstAt - DAY_MS : firstAt
	const to = single ? lastAt + DAY_MS : lastAt
	const xOf = (at: number) =>
		single
			? (LEFT + RIGHT) / 2
			: LEFT + ((RIGHT - LEFT) * (at - from)) / (to - from)
	const yOf = (rating: number) =>
		BOTTOM - ((rating - low) / (high - low)) * (BOTTOM - TOP)
	const grid = [high, (high + low) / 2, low]
	// The picked line is drawn last, over the faded others.
	const drawn = series.toSorted(
		(left, right) =>
			Number(left.playerId === picked) - Number(right.playerId === picked),
	)

	return (
		<div ref={box} className="w-full">
			<svg
				role="img"
				aria-label={`ELO over time: ${series.map((line) => line.name).join(", ")}`}
				width={width}
				height={HEIGHT}
				viewBox={`0 0 ${width} ${HEIGHT}`}
				className="block"
			>
				{grid.map((value) => (
					<g key={value}>
						<line
							x1={LEFT}
							x2={RIGHT}
							y1={yOf(value)}
							y2={yOf(value)}
							stroke="var(--border)"
							strokeWidth="1"
						/>
						<text
							x="0"
							y={yOf(value) + 4}
							fontSize="10"
							fill="var(--muted-foreground)"
							fontFamily="var(--font-mono)"
						>
							{Math.round(value)}
						</text>
					</g>
				))}
				{drawn.map((line) => {
					const points = line.points.map((point) => ({
						...point,
						x: xOf(point.playedAt),
						y: yOf(point.rating),
					}))
					return (
						<g
							key={line.playerId}
							opacity={picked === null || picked === line.playerId ? 1 : 0.15}
						>
							{points.length > 1 && (
								<polyline
									points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
									fill="none"
									stroke={line.color}
									strokeWidth={picked === line.playerId ? 3 : 2}
									strokeDasharray={line.dashed ? "2 5" : undefined}
									strokeLinejoin="round"
									strokeLinecap="round"
								/>
							)}
							{points.map((point) => (
								<circle
									key={point.matchId}
									cx={point.x}
									cy={point.y}
									r="2.5"
									fill={line.color}
								>
									<title>{`${line.name}: ${point.rating} ELO · ${formatMoment(fullDayLabel, point.playedAt)}`}</title>
								</circle>
							))}
						</g>
					)
				})}
				<text
					x={single ? (LEFT + RIGHT) / 2 : LEFT}
					y={HEIGHT - 6}
					textAnchor={single ? "middle" : "start"}
					fontSize="10"
					fill="var(--muted-foreground)"
				>
					{formatMoment(fullDayLabel, firstAt)}
				</text>
				{!single && (
					<text
						x={RIGHT}
						y={HEIGHT - 6}
						textAnchor="end"
						fontSize="10"
						fill="var(--muted-foreground)"
					>
						{formatMoment(fullDayLabel, lastAt)}
					</text>
				)}
			</svg>
			<ul className="-mx-1.5 mt-1 flex flex-wrap">
				{series.map((line) => (
					<li key={line.playerId} className="max-w-full">
						<button
							type="button"
							aria-pressed={picked === line.playerId}
							onClick={() =>
								onPick(picked === line.playerId ? null : line.playerId)
							}
							className={cn(
								"flex min-h-9 max-w-full items-center gap-1.5 rounded-md px-1.5 text-xs text-muted-foreground",
								picked === line.playerId && "bg-muted",
								picked !== null && picked !== line.playerId && "opacity-60",
							)}
						>
							<svg
								width="14"
								height="8"
								aria-hidden="true"
								className="shrink-0"
							>
								<line
									x1="1.5"
									x2="12.5"
									y1="4"
									y2="4"
									stroke={line.color}
									strokeWidth="3"
									strokeDasharray={line.dashed ? "0.5 5" : undefined}
									strokeLinecap="round"
								/>
							</svg>
							<span className="truncate text-foreground">{line.name}</span>
							<span className="font-mono">{line.points.at(-1)?.rating}</span>
						</button>
					</li>
				))}
			</ul>
		</div>
	)
}
