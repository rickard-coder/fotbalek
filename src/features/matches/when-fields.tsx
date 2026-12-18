import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type WhenFieldsProps = {
	playedAt: string
	minutes: string
	onPlayedAtChange: (playedAt: string) => void
	onMinutesChange: (minutes: string) => void
}

// "Kdy se hrálo" and "Délka (min)" side by side; on a very narrow screen the
// length drops under the date so the date stays readable.
export const WhenFields = ({
	playedAt,
	minutes,
	onPlayedAtChange,
	onMinutesChange,
}: WhenFieldsProps) => (
	<div className="flex flex-wrap gap-3">
		<div className="flex min-w-0 flex-[3_1_11rem] flex-col gap-1.5">
			<Label htmlFor="played-at">Kdy se hrálo</Label>
			<Input
				id="played-at"
				type="datetime-local"
				value={playedAt}
				onChange={(event) => onPlayedAtChange(event.target.value)}
			/>
		</div>
		<div className="flex min-w-0 flex-[2_1_7.5rem] flex-col gap-1.5">
			<Label htmlFor="duration">Délka (min)</Label>
			<Input
				id="duration"
				type="number"
				inputMode="numeric"
				min={1}
				placeholder="nepovinné"
				value={minutes}
				onChange={(event) => onMinutesChange(event.target.value)}
			/>
		</div>
	</div>
)
