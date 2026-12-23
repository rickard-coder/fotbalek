import { cn } from "@/lib/utils"
import { FORMATS, type TournamentFormat } from "./tournament-formats"

type FormatRadiosProps = {
	name: string
	value: TournamentFormat
	disabled?: boolean
	onChange: (format: TournamentFormat) => void
}

export const FormatRadios = ({
	name,
	value,
	disabled = false,
	onChange,
}: FormatRadiosProps) => (
	<fieldset className="flex flex-col gap-1.5" disabled={disabled}>
		<legend className="mb-1.5 text-[13px] font-medium">Format</legend>
		{FORMATS.map(({ id, label, hint }) => (
			<label
				key={id}
				className={cn(
					"flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5",
					value === id && "border-primary",
					disabled && "cursor-default opacity-60",
				)}
			>
				<input
					type="radio"
					name={name}
					value={id}
					checked={value === id}
					onChange={() => onChange(id)}
					className="mt-0.5 size-4 accent-primary"
				/>
				<span className="flex flex-col">
					<span className="font-medium">{label}</span>
					{hint && (
						<span className="text-xs text-muted-foreground">{hint}</span>
					)}
				</span>
			</label>
		))}
	</fieldset>
)
