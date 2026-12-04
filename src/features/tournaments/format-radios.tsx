import { cn } from "@/lib/utils"
import { FORMATS, type TournamentFormat } from "./tournament-formats"

type FormatRadiosProps = {
	name: string
	value: TournamentFormat
	onChange: (format: TournamentFormat) => void
}

export const FormatRadios = ({ name, value, onChange }: FormatRadiosProps) => (
	<fieldset className="flex flex-col gap-1.5">
		<legend className="mb-1.5 text-[13px] font-medium">Formát</legend>
		{FORMATS.map(({ id, label, hint }) => (
			<label
				key={id}
				className={cn(
					"flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5",
					value === id && "border-primary",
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
					<span className="text-xs text-muted-foreground">{hint}</span>
				</span>
			</label>
		))}
	</fieldset>
)
