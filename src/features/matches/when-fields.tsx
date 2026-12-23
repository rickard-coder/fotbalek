import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useMe } from "@/lib/use-me"
import { MAX_DURATION_MINUTES } from "../../../worker/domain/played-at"
import { MINUTES_HINT, parseMinutes } from "./parse-minutes"
import { playedAtLimits } from "./played-at-limits"

type WhenFieldsProps = {
	playedAt: string
	minutes: string
	onPlayedAtChange: (playedAt: string) => void
	onMinutesChange: (minutes: string) => void
}

// "Played at" and "Length (min)" side by side; on a very narrow screen the
// length drops under the date so the date stays readable.
export const WhenFields = ({
	playedAt,
	minutes,
	onPlayedAtChange,
	onMinutesChange,
}: WhenFieldsProps) => {
	const me = useMe()
	const limits = playedAtLimits({
		now: Date.now(),
		admin: me.data?.role === "admin",
	})

	const validMinutes = parseMinutes(minutes).ok

	return (
		<div className="flex flex-wrap gap-3">
			<div className="flex min-w-0 flex-[3_1_11rem] flex-col gap-1.5">
				<Label htmlFor="played-at">Played at</Label>
				<Input
					id="played-at"
					type="datetime-local"
					min={limits.min}
					max={limits.max}
					value={playedAt}
					onChange={(event) => onPlayedAtChange(event.target.value)}
				/>
			</div>
			<div className="flex min-w-0 flex-[2_1_7.5rem] flex-col gap-1.5">
				<Label htmlFor="duration">Length (min)</Label>
				<Input
					id="duration"
					type="number"
					inputMode="numeric"
					min={1}
					max={MAX_DURATION_MINUTES}
					placeholder="optional"
					value={minutes}
					aria-invalid={!validMinutes}
					aria-describedby={validMinutes ? undefined : "duration-error"}
					onChange={(event) => onMinutesChange(event.target.value)}
				/>
			</div>
			{!validMinutes && (
				<p id="duration-error" className="w-full text-sm text-destructive">
					{MINUTES_HINT}
				</p>
			)}
		</div>
	)
}
