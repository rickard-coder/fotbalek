type EloChartProps = { history: number[]; played: number }

const LEFT = 34
const RIGHT = 310
const TOP = 10
const BOTTOM = 110

export const EloChart = ({ history, played }: EloChartProps) => {
	const count = history.length
	const low = Math.floor(Math.min(...history) / 50) * 50
	const high = Math.max(Math.ceil(Math.max(...history) / 50) * 50, low + 50)
	const xOf = (index: number) =>
		count === 1 ? RIGHT : LEFT + ((RIGHT - LEFT) * index) / (count - 1)
	const yOf = (value: number) =>
		BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP)
	const points = history.map((value, index) => ({
		x: xOf(index),
		y: yOf(value),
		value,
		match: played - count + index + 1,
	}))
	const last = points[count - 1]
	const grid = [high, (high + low) / 2, low]

	return (
		<svg
			role="img"
			aria-label={`Vývoj ELO za posledních ${count} zápasů: z ${history[0]} na ${last.value}`}
			width="100%"
			height="120"
			viewBox="0 0 326 120"
			className="block"
		>
			{grid.map((value) => (
				<g key={value}>
					<line
						x1={LEFT}
						x2="320"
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
			<polyline
				points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
				fill="none"
				stroke="var(--foreground)"
				strokeWidth="2"
				strokeLinejoin="round"
				strokeLinecap="round"
			/>
			<circle
				cx={last.x}
				cy={last.y}
				r="4.5"
				fill="var(--foreground)"
				stroke="var(--background)"
				strokeWidth="2"
			/>
			<text
				x={last.x - 10}
				y={Math.max(last.y - 10, 11)}
				textAnchor="end"
				fontSize="11"
				fontWeight="600"
				fill="var(--foreground)"
				fontFamily="var(--font-mono)"
			>
				{last.value}
			</text>
			{points.map(({ x, y, value, match }) => (
				<circle key={match} cx={x} cy={y} r="8" fill="transparent">
					<title>{`${value} ELO · zápas č. ${match}`}</title>
				</circle>
			))}
		</svg>
	)
}
